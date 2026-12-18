import {
    AlertTriangle,
    Ban,
    CalendarDays,
    CheckCircle2,
    CircleDollarSign,
    History,
    Pencil,
    Plus,
    ReceiptText,
    Search,
    Trash2,
    Wallet,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import RelatedRecord from "@backend/components/input/RelatedRecord";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import { Checkbox } from "@backend/components/ui/checkbox";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { invoiceService } from "@backend/services/invoiceService";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as formatMoney } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import InvoicePaymentHistoryModal from "./components/InvoicePaymentHistoryModal";

const initialFilters = {
    search: "",
    status: "",
    date_from: "",
    date_to: "",
    due_date: "",
    payment_date: "",
    created_by: "",
    per_page: 20,
};

const isInvoiceDeletable = (invoice) =>
    Number(invoice.payments_count || 0) === 0 || ["cancelled", "void"].includes(invoice.status);

const statusOptions = [
    { label: "Draft", value: "draft" },
    { label: "Unpaid", value: "unpaid" },
    { label: "Partial", value: "partial" },
    { label: "Paid", value: "paid" },
    { label: "Due", value: "outstanding" },
    { label: "Overdue", value: "overdue" },
    { label: "Cancelled", value: "cancelled" },
    { label: "Void", value: "void" },
];

function titleCase(value) {
    return String(value || "-").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function invoiceSourceLabel(invoice) {
    if (!invoice.source_type) return "Walk-in Invoice";

    return `${titleCase(invoice.source_type)} Invoice`;
}

function CustomerCell({ invoice }) {
    const customerRecord = invoice.customer_id
        ? {
            value: String(invoice.customer_id),
            label: invoice.billing_name || `Customer #${invoice.customer_id}`,
            url: ROUTES.customers.profile(invoice.customer_id),
        }
        : null;
    const relatedRecord = invoice.source_type !== "customer" ? invoice.related_record : null;

    return (
        <div className="min-w-0 max-w-sm">
            <RelatedRecord
                record={customerRecord}
                emptyText={invoice.billing_name || "No customer"}
                showDescription={false}
            />
            <div className="truncate text-xs text-slate-400">{invoice.billing_phone || invoice.billing_email || "-"}</div>
            {relatedRecord ? (
                <div className="mt-0.5 min-w-0" title={relatedRecord.label}>
                    <RelatedRecord
                        record={relatedRecord}
                        showDescription={false}
                        className="max-w-full text-xs"
                    />
                </div>
            ) : null}
        </div>
    );
}

function invoicePaymentStatus(invoice) {
    if (["cancelled", "void", "draft"].includes(invoice.status)) {
        return invoice.status;
    }

    return ["partial", "paid"].includes(invoice.payment_status)
        ? invoice.payment_status
        : "unpaid";
}

function Badge({ value }) {
    const color = {
        draft: "bg-slate-50 text-slate-700 border-slate-200",
        sent: "bg-blue-50 text-blue-700 border-blue-100",
        paid: "bg-emerald-50 text-emerald-700 border-emerald-100",
        partial: "bg-amber-50 text-amber-700 border-amber-100",
        unpaid: "bg-rose-50 text-rose-700 border-rose-100",
        overdue: "bg-red-50 text-red-700 border-red-100",
        cancelled: "bg-rose-50 text-rose-700 border-rose-100",
        void: "bg-zinc-100 text-zinc-700 border-zinc-200",
    }[value] || "bg-slate-50 text-slate-700 border-slate-100";

    return <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${color}`}>{titleCase(value)}</span>;
}

function StatCard({ title, value, subtitle, icon: Icon, iconTone, valueTone, onClick, disabled }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={`Filter invoices by ${title.toLowerCase()}`}
            className="min-w-0 w-full rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-cPrimary500 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cPrimary500 disabled:cursor-wait disabled:hover:border-slate-200"
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <span className="block text-sm text-slate-500">{title}</span>
                    <span className={`mt-1 block break-words text-xl font-bold tabular-nums ${valueTone}`}>{value}</span>
                    <span className="mt-1 block text-xs text-slate-400">{subtitle}</span>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconTone}`}>
                    <Icon size={20} />
                </div>
            </div>
        </button>
    );
}

function buildInvoiceParams(filters, page = 1) {
    const next = { page, per_page: filters.per_page };

    Object.entries(filters).forEach(([key, value]) => {
        if (key === "per_page") return;
        if (value !== "" && value !== null && value !== undefined) {
            next[key] = value;
        }
    });

    return next;
}

export default function Invoices() {
    const can = useCan();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    // A link can open the list on one status, such as overdue invoices from the dashboard.
    const [filters, setFilters] = useState(() => ({ ...initialFilters, status: searchParams.get("status") || "" }));
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState([]);
    const selectableInvoices = useMemo(
        () => rows.filter(isInvoiceDeletable),
        [rows]
    );
    const selection = useBulkSelection(selectableInvoices);
    const selectedRows = useMemo(
        () => rows.filter((row) => selection.selectedIds.includes(row.id)),
        [rows, selection.selectedIds]
    );
    const [stats, setStats] = useState({});
    const [creators, setCreators] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [historyInvoice, setHistoryInvoice] = useState(null);
    const [historyOpen, setHistoryOpen] = useState(false);
    const latestRequest = useRef(0);
    const summaryLoaded = useRef(false);
    const activeRequest = useRef(null);
    const skipPresetSearchRef = useRef(null);
    const confirmModal = useConfirmAlertModalHook();

    const params = useMemo(() => buildInvoiceParams(filters, page), [filters, page]);

    const loadInvoices = async (requestParams = params, { refreshSummary = false } = {}) => {
        const requestId = latestRequest.current + 1;
        latestRequest.current = requestId;
        activeRequest.current?.abort();
        const controller = new AbortController();
        activeRequest.current = controller;
        setLoading(true);
        setError(null);

        try {
            const includeSummary = refreshSummary || !summaryLoaded.current;
            const response = await invoiceService.list(
                { ...requestParams, include_summary: includeSummary ? 1 : 0 },
                { signal: controller.signal },
            );
            if (requestId !== latestRequest.current) return;
            setRows(response.data || []);
            if (response.stats) {
                setStats(response.stats);
                setCreators(response.creators || []);
                summaryLoaded.current = true;
            }
            setMeta(response.meta || {});
        } catch (err) {
            if (err.code === "ERR_CANCELED") return;
            if (requestId === latestRequest.current) {
                setError(err.response?.data?.message || err.message || "Unable to load invoices.");
            }
        } finally {
            if (requestId === latestRequest.current) setLoading(false);
        }
    };

    useEffect(() => {
        loadInvoices(params);
    }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => activeRequest.current?.abort(), []);

    const submitSearch = (next = filters) => {
        if (skipPresetSearchRef.current === JSON.stringify(next)) {
            skipPresetSearchRef.current = null;
            return;
        }
        skipPresetSearchRef.current = null;
        selection.clearSelection();
        const nextParams = buildInvoiceParams(next, 1);

        if (page === 1) {
            loadInvoices(nextParams);
            return;
        }

        setPage(1);
    };

    const resetFilters = () => {
        skipPresetSearchRef.current = null;
        selection.clearSelection();
        setFilters(initialFilters);

        if (page === 1) {
            loadInvoices({ page: 1, per_page: initialFilters.per_page });
            return;
        }

        setPage(1);
    };

    const applyCardPreset = (preset) => {
        selection.clearSelection();
        const next = { ...initialFilters, per_page: filters.per_page, ...preset };
        skipPresetSearchRef.current = JSON.stringify(next);
        setFilters(next);

        if (page === 1) {
            loadInvoices(buildInvoiceParams(next, 1));
            return;
        }

        setPage(1);
    };

    const changePerPage = (value) => {
        selection.clearSelection();
        const next = { ...filters, per_page: Number(value) };
        setFilters(next);

        if (page === 1) {
            loadInvoices(buildInvoiceParams(next, 1));
            return;
        }

        setPage(1);
    };

    const deleteInvoice = async (invoice) => {
        const ok = await confirmModal.configAlertModal({
            title: "Delete Invoice",
            message: `Delete invoice "${invoice.invoice_no}"? This cannot be undone.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!ok) return;

        try {
            await invoiceService.remove(invoice.id);
            toastNotify.success("Invoice deleted successfully.");
            loadInvoices(params, { refreshSummary: true });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Unable to delete invoice.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const cancelInvoice = async (invoice) => {
        const ok = await confirmModal.configAlertModal({
            title: "Cancel Invoice",
            message: `Cancel invoice "${invoice.invoice_no}"? All active payments on this invoice will also be cancelled. This cannot be undone.`,
            type: "danger",
            confirmText: "Cancel Invoice",
            cancelText: "Keep Invoice",
        });

        if (!ok) return;

        try {
            await invoiceService.cancel(invoice.id);
            toastNotify.success("Invoice cancelled successfully.");
            loadInvoices(params, { refreshSummary: true });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Unable to cancel invoice.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const openPaymentHistory = async (invoice) => {
        try {
            const full = await invoiceService.show(invoice.id);
            setHistoryInvoice(full);
            setHistoryOpen(true);
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Unable to load payment history.");
        }
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await invoiceService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.message);
            await loadInvoices(params, { refreshSummary: true });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Unable to update selected invoices.");
            throw err;
        }
    };

    const bulkActions = [
        {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            permission: "invoices-delete",
            disabled: ({ selectedRows: selected }) => selected.length === 0,
            confirm: (_, { selectedRows: selected }) => {
                return (
                    <span className="block space-y-2">
                        <span className="block font-medium text-slate-700">
                            {selected.length} invoice{selected.length === 1 ? "" : "s"} will be deleted.
                        </span>
                        <span className="block text-xs text-slate-500">
                            Only draft and cancelled invoices were selected. Locked invoices were not included.
                        </span>
                    </span>
                );
            },
            confirmLabel: "Delete invoices",
            handler: runBulkAction,
        },
    ];

    const statCards = [
        { title: "Total Invoices", value: Number(stats.total_invoices || 0).toLocaleString(), subtitle: "All invoices", preset: {}, icon: ReceiptText, iconTone: "bg-blue-50 text-blue-600", valueTone: "text-blue-700" },
        { title: "Invoiced Amount", value: formatMoney(stats.invoiced_amount ?? 0), subtitle: "Active invoice value", preset: { status: "active" }, icon: CircleDollarSign, iconTone: "bg-violet-50 text-violet-600", valueTone: "text-violet-700" },
        { title: "Total Paid", value: formatMoney(stats.paid_amount ?? 0), subtitle: "Collected on invoices", preset: { status: "has_payment" }, icon: CheckCircle2, iconTone: "bg-emerald-50 text-emerald-600", valueTone: "text-emerald-700" },
        { title: "Total Due", value: formatMoney(stats.total_receivable ?? 0), subtitle: "Unpaid balance", preset: { status: "outstanding" }, icon: Wallet, iconTone: "bg-amber-50 text-amber-600", valueTone: "text-amber-700" },
        { title: "Overdue Amount", value: formatMoney(stats.overdue_amount ?? 0), subtitle: `${Number(stats.overdue_invoice_count || 0).toLocaleString()} overdue invoices`, preset: { status: "overdue" }, icon: AlertTriangle, iconTone: "bg-rose-50 text-rose-600", valueTone: "text-rose-700" },
        { title: "Today's Collection", value: formatMoney(stats.received_today ?? 0), subtitle: `${Number(stats.due_today_count || 0).toLocaleString()} invoices due today`, preset: { payment_date: stats.today }, icon: CalendarDays, iconTone: "bg-teal-50 text-teal-600", valueTone: "text-teal-700" },
    ];
    const resultCount = Number(meta.total || 0);
    const hasActiveFilters = Object.entries(filters).some(
        ([key, value]) => key !== "per_page" && value !== "" && value !== null && value !== undefined
    );

    return (
        <div className="min-h-screen">
            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
                    <p className="mt-1 text-sm text-slate-500">Create, review, and manage customer invoices in one place.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {can("invoices-create") ? <button
                        type="button"
                        onClick={() => navigate(ROUTES.invoice.create)}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white hover:bg-cPrimary600"
                    >
                        <Plus size={16} /> New Invoice
                    </button> : null}
                </div>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                {statCards.map((item) => <StatCard key={item.title} {...item} disabled={!summaryLoaded.current} onClick={() => applyCardPreset(item.preset)} />)}
            </div>

            <div className="relative z-20">
            <DataTableFilters
                title={
                    <div>
                        <span className="block">Invoice List</span>
                        {hasActiveFilters && !loading && !error ? (
                            <span className="mt-0.5 block text-xs font-normal text-slate-500">
                                {resultCount.toLocaleString()} invoice{resultCount === 1 ? "" : "s"} found
                            </span>
                        ) : null}
                    </div>
                }
                variant="dropdown"
                fields={[
                    { name: "search", type: "search", placeholder: "Search by invoice no, customer name, email or phone", showInToolbar: true },
                    { name: "status", type: "select", label: "Status", placeholder: "All Statuses", options: statusOptions },
                    { name: "date_from", type: "date", label: "Issue Date From",  placeholder: "From date", inputClassName:"w-50", showInToolbar: true },
                    { name: "date_to", type: "date", label: "Issue Date To", placeholder: "To date", inputClassName:"w-50", showInToolbar: true },
                    { name: "due_date", type: "date", label: "Due Date" },
                    { name: "payment_date", type: "date", label: "Payment Date" },
                    { name: "created_by", type: "select", label: "Created By", placeholder: "All Staff", options: creators },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={submitSearch}
                onReset={resetFilters}
                debounceMs={400}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="invoice" entityNamePlural="invoices" floating />
            </div>

            {error ? <div className="my-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div> : null}

            <DataTable
                className="relative z-10"
                columns={[
                    { key: "selection", label: <Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} disabled={!selectableInvoices.length} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all deletable invoices on this page" title="Select all deletable invoices" />, width: "48px" },
                    { label: "Invoice", minWidth: "150px" },
                    { label: "Customer", minWidth: "240px" },
                    { label: "Dates", minWidth: "160px" },
                    { label: "Paid / Total", minWidth: "180px" },
                    { label: "Due", minWidth: "110px" },
                    { label: "Status", minWidth: "120px" },
                    { label: "Actions", width: "130px", className: "text-center" },
                ]}
                data={rows}
                loading={loading}
                notFoundMessage={
                    <div className="flex flex-col items-center gap-2 py-8 text-slate-400">
                        <Search size={32} className="opacity-40" />
                        <p className="text-sm font-medium">No invoices found.</p>
                    </div>
                }
                renderRow={(invoice) => (
                    <DataTableRow key={invoice.id}>
                        <DataTableCell>
                            <span title={isInvoiceDeletable(invoice) ? "Select invoice" : "Cancel this invoice before deleting it"}>
                                <Checkbox
                                    checked={selection.isSelected(invoice.id)}
                                    disabled={!isInvoiceDeletable(invoice)}
                                    onCheckedChange={(checked) => selection.toggleOne(invoice.id, checked === true)}
                                    aria-label={`Select invoice ${invoice.invoice_no}`}
                                />
                            </span>
                        </DataTableCell>
                        <DataTableCell>
                            <div className="font-semibold text-slate-900">{invoice.invoice_no}</div>
                            <div className="text-xs text-slate-400">{invoiceSourceLabel(invoice)}</div>
                        </DataTableCell>
                        <DataTableCell>
                            <CustomerCell invoice={invoice} />
                        </DataTableCell>
                        <DataTableCell>
                            <div className="space-y-0.5 whitespace-nowrap text-xs text-slate-700">
                                <div><span className="text-slate-400">Issue Date: </span>{formatDate(invoice.issue_date)}</div>
                                <div>
                                    <span className={invoice.is_overdue && Number(invoice.due_amount) > 0 ? "text-red-600" : undefined}>
                                        <span className={invoice.is_overdue && Number(invoice.due_amount) > 0 ? "text-red-500" : "text-slate-400"}>Due Date: </span>
                                        {formatDate(invoice.due_date)}
                                    </span>
                                    {invoice.is_overdue && Number(invoice.due_amount) > 0 ? (
                                        <span className="mt-0.5 flex items-center gap-1 font-medium text-red-600">
                                            <AlertTriangle size={12} /> Overdue
                                        </span>
                                    ) : null}
                                </div>
                            </div>
                        </DataTableCell>
                        <DataTableCell>
                                <div className="whitespace-nowrap text-sm tabular-nums text-slate-500" title="Paid / Total">
                                    {formatMoney(invoice.paid_amount, invoice.currency)} / {formatMoney(invoice.total, invoice.currency)}
                                </div>
                        </DataTableCell>
                        <DataTableCell>
                            <div className={`whitespace-nowrap font-semibold tabular-nums ${Number(invoice.due_amount) > 0 ? "text-rose-600" : "text-slate-400"}`}>
                                {formatMoney(invoice.due_amount, invoice.currency)}
                            </div>
                        </DataTableCell>
                        <DataTableCell><Badge value={invoicePaymentStatus(invoice)} /></DataTableCell>
                        <DataTableCell className="text-center">
                            {(() => {
                                const isDraft = invoice.status === "draft";
                                const hasPayments = Number(invoice.payments_count || 0) > 0;
                                const isClosed = ["cancelled", "void"].includes(invoice.status);
                                const isDeletable = isInvoiceDeletable(invoice);
                                const isCancellable = !isClosed && (!isDraft || hasPayments);
                                const menuItems = [
                                    isDraft && can("invoices-edit") && { iconComponent: <Pencil size={15} />, label: "Edit", onClick: () => navigate(ROUTES.invoice.edit(invoice.id)) },
                                    hasPayments && { iconComponent: <History size={15} />, label: "Payment History", onClick: () => openPaymentHistory(invoice) },
                                    isDeletable && can("invoices-delete") && { iconComponent: <Trash2 size={15} />, label: "Delete", onClick: () => deleteInvoice(invoice), isRed: true },
                                    isCancellable && can("invoices-edit") && {
                                        iconComponent: <Ban size={15} />,
                                        label: "Cancel Invoice",
                                        onClick: () => cancelInvoice(invoice),
                                        isRed: true,
                                    },
                                ].filter(Boolean);

                                return (
                                    <div className="flex items-center justify-center gap-1.5">
                                        <TableViewButton title="View invoice" onClick={() => navigate(ROUTES.invoice.details(invoice.id))}>
                                            View
                                        </TableViewButton>
                                        {menuItems.length > 0 ? (
                                            <CommonListDropdown
                                                button={<TableMoreButton title="More actions" />}
                                                position="bottom"
                                                width="w-[170px]"
                                                items={menuItems}
                                            />
                                        ) : null}
                                    </div>
                                );
                            })()}
                        </DataTableCell>
                    </DataTableRow>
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
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />

            <InvoicePaymentHistoryModal
                open={historyOpen}
                invoice={historyInvoice}
                onClose={() => setHistoryOpen(false)}
                onChanged={() => {
                    openPaymentHistory(historyInvoice);
                    loadInvoices(params, { refreshSummary: true });
                }}
            />
        </div>
    );
}
