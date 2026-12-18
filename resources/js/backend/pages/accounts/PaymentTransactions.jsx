import {
    CreditCard,
    Download,
    Plus,
    Printer,
    ReceiptText,
    RotateCcw,
    Ticket,
    Trash2,
    XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import { usePaymentMethods } from "@backend/components/input/payment";
import RelatedRecord from "@backend/components/input/RelatedRecord";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import { Checkbox } from "@backend/components/ui/checkbox";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { paymentTransactionService } from "@backend/services/paymentTransactionService";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";
import { toastNotify } from "@backend/utils/toast";

import InvoiceQuickViewModal from "./components/InvoiceQuickViewModal";
import PaymentDetailsModal from "./components/PaymentDetailsModal";
import ReceivePaymentModal from "./components/ReceivePaymentModal";
import RefundPaymentModal from "./components/RefundPaymentModal";
import VoidPaymentModal from "./components/VoidPaymentModal";
import {
    Badge,
    formatDate,
    formatMoney,
    PageHeader,
    StatCard,
    titleCase,
} from "./shared";

const typeOptions = [
    { label: "All Types", value: "" },
    { label: "Payment", value: "payment" },
    { label: "Expense", value: "expense_payment" },
    { label: "Refund", value: "refund" },
];

const statusOptions = [
    { label: "All Status", value: "" },
    { label: "Pending", value: "pending" },
    { label: "Completed", value: "completed" },
    { label: "Failed", value: "failed" },
    { label: "Cancelled", value: "cancelled" },
    { label: "Refunded", value: "refunded" },
];

function CustomerRelatedRecord({ payment }) {
    const customerRecord = payment.customer_id
        ? {
            value: String(payment.customer_id),
            label: payment.customer_name || `Customer #${payment.customer_id}`,
            url: ROUTES.customers.profile(payment.customer_id),
        }
        : null;
    const invoiceRecord = payment.invoice_id
        ? {
            value: String(payment.invoice_id),
            label: payment.invoice_no || `Invoice #${payment.invoice_id}`,
            url: ROUTES.invoice.details(payment.invoice_id),
        }
        : null;
    const sourceRecord = payment.related_record
        ? {
            ...payment.related_record,
            label: payment.source_reference || payment.related_record.label,
        }
        : null;
    const expenseRecord = payment.expense_id
        ? {
            value: String(payment.expense_id),
            label: payment.expense_no || `Expense #${payment.expense_id}`,
            url: ROUTES.expense.details(payment.expense_id),
        }
        : null;

    return (
        <div className="min-w-0 space-y-1">
            <RelatedRecord
                record={customerRecord}
                emptyText={payment.customer_name || "No customer"}
                showDescription={false}
            />
            {invoiceRecord ? (
                <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 text-xs text-slate-400">Invoice:</span>
                    <RelatedRecord
                        record={invoiceRecord}
                        className="text-xs"
                        showDescription={false}
                    />
                </div>
            ) : null}
            {expenseRecord ? (
                <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 text-xs text-slate-400">Expense:</span>
                    <RelatedRecord record={expenseRecord} className="text-xs" showDescription={false} />
                </div>
            ) : null}
            {!invoiceRecord && !expenseRecord && sourceRecord ? (
                <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 text-xs text-slate-400">Source:</span>
                    <RelatedRecord record={sourceRecord} className="text-xs" showDescription={false} />
                </div>
            ) : null}
            {!invoiceRecord && !sourceRecord && !expenseRecord
                ? <p className="text-xs text-slate-400">No related record</p>
                : null}
        </div>
    );
}

export default function PaymentTransactions() {
    const { methods: paymentMethods } = usePaymentMethods();
    const methodOptions = useMemo(() => [
        { label: "All Methods", value: "" },
        ...paymentMethods.map(({ label, value }) => ({ label, value })),
    ], [paymentMethods]);
    const navigate = useNavigate();
    const can = useCan();
    const canBulkVoid = can("transactions-void");
    const canDelete = can("transactions-delete");
    const canBulkAction = canBulkVoid || canDelete;
    const confirmModal = useConfirmAlertModalHook();

    const [search, setSearch] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [type, setType] = useState("");
    const [method, setMethod] = useState("");
    const [status, setStatus] = useState("");
    const [receivedBy, setReceivedBy] = useState("");
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);

    const [rows, setRows] = useState([]);
    const selection = useBulkSelection(rows);
    const selectedRows = useMemo(
        () => rows.filter((row) => selection.selectedIds.includes(row.id)),
        [rows, selection.selectedIds]
    );
    const [stats, setStats] = useState({});
    const [receivers, setReceivers] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [detailsPayment, setDetailsPayment] = useState(null);
    const [invoiceViewId, setInvoiceViewId] = useState(null);
    const [voidTarget, setVoidTarget] = useState(null);
    const [voiding, setVoiding] = useState(false);
    const [receiveOpen, setReceiveOpen] = useState(false);
    const [receiving, setReceiving] = useState(false);
    const [receiveErrors, setReceiveErrors] = useState({});
    const [refundTarget, setRefundTarget] = useState(null);
    const [refunding, setRefunding] = useState(false);
    const [refundErrors, setRefundErrors] = useState({});

    const params = useMemo(() => ({
        search: search || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        type: type || undefined,
        method: method || undefined,
        status: status || undefined,
        received_by: receivedBy || undefined,
        page,
        per_page: perPage,
    }), [search, dateFrom, dateTo, type, method, status, receivedBy, page, perPage]);

    const loadPayments = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const response = await paymentTransactionService.list(params);
            setRows(response.data || []);
            setStats(response.stats || {});
            setReceivers(response.receivers || []);
            setMeta(response.meta || {});
        } catch (err) {
            setError(err.response?.data?.message || err.message || "Unable to load payment transactions.");
        } finally {
            setLoading(false);
        }
    }, [params]);

    useEffect(() => {
        const timeout = window.setTimeout(loadPayments, search ? 300 : 0);
        return () => window.clearTimeout(timeout);
    }, [loadPayments, search]);

    useEffect(() => {
        setPage(1);
    }, [search, dateFrom, dateTo, type, method, status, receivedBy]);

    const receiverOptions = useMemo(() => [{ label: "All Staff", value: "" }, ...receivers], [receivers]);
    const filterValues = useMemo(() => ({
        search,
        date_from: dateFrom,
        date_to: dateTo,
        type,
        method,
        status,
        received_by: receivedBy,
    }), [dateFrom, dateTo, method, receivedBy, search, status, type]);

    const updateFilters = (updater) => {
        selection.clearSelection();
        const next = typeof updater === "function" ? updater(filterValues) : updater;
        setSearch(next.search ?? "");
        setDateFrom(next.date_from ?? "");
        setDateTo(next.date_to ?? "");
        setType(next.type ?? "");
        setMethod(next.method ?? "");
        setStatus(next.status ?? "");
        setReceivedBy(next.received_by ?? "");
    };

    const resetFilters = () => {
        updateFilters({ search: "", date_from: "", date_to: "", type: "", method: "", status: "", received_by: "" });
        setPage(1);
    };

    const typeStats = stats.types || {};
    const transactionCards = [
        { filterType: "payment", title: "Payments", icon: CreditCard, tone: "emerald" },
        { filterType: "expense_payment", title: "Expense Payments", icon: ReceiptText, tone: "sky" },
        { filterType: "refund", title: "Refunds", icon: RotateCcw, tone: "amber" },
    ].map((card) => {
        const summary = typeStats[card.filterType] || {};
        const completed = summary.completed_count || 0;
        const cancelled = summary.cancelled_count || 0;

        return {
            ...card,
            value: summary.total_count || 0,
            subtitle: `${completed} completed${cancelled ? ` · ${cancelled} cancelled` : ""}`,
        };
    });
    const cancelledCount = Object.values(typeStats).reduce(
        (total, summary) => total + Number(summary?.cancelled_count || 0),
        0,
    );
    const statCards = [
        ...transactionCards,
        {
            filterStatus: "cancelled",
            title: "Cancelled",
            icon: XCircle,
            tone: "rose",
            value: cancelledCount,
            subtitle: "Cancelled transaction records",
        },
    ];

    const applyCardFilter = (card) => {
        selection.clearSelection();
        if (card.filterStatus) {
            const isActive = status === card.filterStatus && !type;
            setType("");
            setStatus(isActive ? "" : card.filterStatus);
            return;
        }

        const isActive = type === card.filterType && !status;
        setStatus("");
        setType(isActive ? "" : card.filterType);
    };

    const confirmVoid = async (reason) => {
        setVoiding(true);
        try {
            await paymentTransactionService.void(voidTarget.id, reason);
            toastNotify.success("Payment cancelled successfully.");
            setVoidTarget(null);
            setDetailsPayment(null);
            await loadPayments();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to cancel payment.");
        } finally {
            setVoiding(false);
        }
    };

    const collectReceivePayment = async (invoice, payload) => {
        setReceiving(true);
        setReceiveErrors({});
        try {
            await paymentTransactionService.collect({
                invoice_id: invoice.id,
                amount: payload.amount,
                method: payload.method,
                reference_no: payload.reference_no || null,
                note: payload.note || null,
                meta: payload.meta,
            });
            toastNotify.success("Payment collected successfully.");
            setReceiveOpen(false);
            await loadPayments();
        } catch (err) {
            if (err.response?.status === 422) {
                setReceiveErrors(Object.fromEntries(Object.entries(err.response.data?.errors || {}).map(([field, messages]) => [field, Array.isArray(messages) ? messages[0] : messages])));
            }
            toastNotify.error(err.response?.data?.message || "Failed to collect payment.");
        } finally {
            setReceiving(false);
        }
    };

    const issueRefund = async (payload) => {
        setRefunding(true);
        setRefundErrors({});
        try {
            await paymentTransactionService.refund(refundTarget.id, payload);
            toastNotify.success("Refund processed successfully.");
            setRefundTarget(null);
            setDetailsPayment(null);
            await loadPayments();
        } catch (err) {
            setRefundErrors(Object.fromEntries(Object.entries(err.response?.data?.errors || {}).map(([field, messages]) => [
                field,
                Array.isArray(messages) ? messages[0] : messages,
            ])));
            toastNotify.error(err.response?.data?.message || "Unable to process refund.");
        } finally {
            setRefunding(false);
        }
    };

    const deleteTransaction = async (payment) => {
        if (payment.status !== "cancelled") return;

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Transaction",
            message: `Permanently delete cancelled transaction "${payment.payment_no}"? This cannot be undone.`,
            type: "danger",
            confirmText: "Permanently delete",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        try {
            const response = await paymentTransactionService.destroy(payment.id);
            confirmModal.handleAlertClose();
            setDetailsPayment(null);
            toastNotify.success(response.message || "Cancelled transaction deleted permanently.");
            await loadPayments();
        } catch (err) {
            confirmModal.handleAlertClose();
            window.setTimeout(() => {
                toastNotify.error(err.response?.data?.message || "Unable to delete transaction.");
            }, 0);
        }
    };

    const rowActions = (payment) => ([
        payment.invoice_id ? { label: "View Invoice", iconComponent: <ReceiptText size={15} />, onClick: () => setInvoiceViewId(payment.invoice_id) } : null,
        payment.related_record?.url ? {
            label: "View Related Record",
            iconComponent: <Ticket size={15} />,
            onClick: () => navigate(payment.related_record.url),
        } : null,
        can("refunds") && payment.refundable ? {
            label: "Issue Refund",
            iconComponent: <RotateCcw size={15} />,
            onClick: () => {
                setRefundErrors({});
                setRefundTarget(payment);
            },
        } : null,
        { label: "Print Receipt", iconComponent: <Printer size={15} />, onClick: () => paymentTransactionService.printReceipt(payment.id).catch(() => toastNotify.error("Unable to open receipt.")) },
        { label: "Download Receipt PDF", iconComponent: <Download size={15} />, onClick: () => paymentTransactionService.downloadReceipt(payment.id, payment.payment_no).catch(() => toastNotify.error("Unable to download receipt.")) },
        can("transactions-void") && payment.voidable ? {
            label: "Cancel Payment",
            iconComponent: <RotateCcw size={15} />,
            isRed: true,
            onClick: () => setVoidTarget(payment),
        } : null,
        canDelete ? {
            label: "Delete",
            iconComponent: <Trash2 size={15} />,
            description: payment.status === "cancelled" ? null : "Cancel this transaction before deleting it.",
            disabled: payment.status !== "cancelled",
            isRed: true,
            onClick: () => deleteTransaction(payment),
        } : null,
    ].filter(Boolean));

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await paymentTransactionService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.message);
            await loadPayments();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Unable to process selected transactions.");
            throw err;
        }
    };

    const bulkActions = [
        {
            key: "void",
            label: "Cancel payments",
            icon: XCircle,
            variant: "danger",
            permission: "transactions-void",
            fields: [{ name: "reason", label: "Cancellation reason", type: "textarea", required: true, rows: 3, placeholder: "Explain why these payments are being cancelled" }],
            disabled: ({ selectedRows: selected }) => !selected.some((payment) => payment.voidable),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter((payment) => payment.voidable).length;
                const skipped = selected.length - eligible;
                return `Cancel ${eligible} eligible payment${eligible === 1 ? "" : "s"}? Ledger totals will be recalculated.${skipped ? ` ${skipped} protected transaction${skipped === 1 ? "" : "s"} will be skipped.` : ""}`;
            },
            confirmLabel: "Cancel payments",
            handler: runBulkAction,
        },
        {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            permission: "transactions-delete",
            disabled: ({ selectedRows: selected }) => !selected.some((payment) => payment.status === "cancelled"),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter((payment) => payment.status === "cancelled").length;
                const skipped = selected.length - eligible;
                return `Permanently delete ${eligible} cancelled transaction${eligible === 1 ? "" : "s"}? This cannot be undone.${skipped ? ` ${skipped} non-cancelled transaction${skipped === 1 ? "" : "s"} will be skipped.` : ""}`;
            },
            confirmLabel: "Permanently delete",
            handler: runBulkAction,
        },
    ];

    return (
        <div className="min-h-screen">
            <PageHeader
                icon={CreditCard}
                title="Transactions"
                subtitle="Customer payments, expense payments, refunds and cancelled transaction records."
                actions={(
                    <button
                        onClick={() => setReceiveOpen(true)}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                    >
                        <Plus size={16} /> Receive Payment
                    </button>
                )}
            />

            <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                {statCards.map((item) => (
                    <StatCard
                        key={item.filterType || item.filterStatus}
                        {...item}
                        active={item.filterStatus
                            ? status === item.filterStatus && !type
                            : type === item.filterType && !status}
                        onClick={() => applyCardFilter(item)}
                    />
                ))}
            </div>

            <div className="relative z-20">
            <DataTableFilters
                variant="dropdown"
                title="Transaction List"
                fields={[
                    { name: "search", type: "search", placeholder: "Search payment, invoice, order, customer or reference", showInToolbar: true },
                    { name: "date_from", type: "date", label: "Date From", placeholder: "From date" },
                    { name: "date_to", type: "date", label: "Date To", placeholder: "To date" },
                    { name: "type", type: "select", label: "Transaction Type", placeholder: "All Types", options: typeOptions.filter((option) => option.value) },
                    { name: "method", type: "select", label: "Payment Method", placeholder: "All Methods", options: methodOptions.filter((option) => option.value) },
                    { name: "status", type: "select", label: "Status", placeholder: "All Statuses", options: statusOptions.filter((option) => option.value) },
                    { name: "received_by", type: "select", label: "Received By", placeholder: "All Staff", options: receiverOptions.filter((option) => option.value) },
                ]}
                filters={filterValues}
                setFilters={updateFilters}
                manual={false}
                onReset={resetFilters}
                debounceMs={400}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} can={can} entityName="transaction" entityNamePlural="transactions" floating />
            </div>
            <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report">
                {error && <div className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500">
                            <tr>
                                {canBulkAction ? <th className="w-12 px-4 py-3"><Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all transactions on this page" /></th> : null}
                                <th className="px-4 py-3 font-semibold">Payment No</th>
                                <th className="px-4 py-3 font-semibold">Date</th>
                                <th className="px-4 py-3 font-semibold">Customer / Related Record</th>
                                <th className="px-4 py-3 font-semibold">Type</th>
                                <th className="px-4 py-3 font-semibold">Method</th>
                                <th className="px-4 py-3 font-semibold">Amount</th>
                                <th className="px-4 py-3 font-semibold">Status</th>
                                <th className="px-4 py-3 font-semibold">Received By</th>
                                <th className="px-4 py-3 text-center font-semibold">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr><td colSpan={canBulkAction ? 10 : 9} className="px-4 py-10 text-center text-slate-500">Loading payment transactions...</td></tr>
                            ) : rows.length === 0 ? (
                                <tr><td colSpan={canBulkAction ? 10 : 9} className="px-4 py-10 text-center text-slate-500">No payment transactions found.</td></tr>
                            ) : rows.map((payment) => (
                                <tr key={payment.id} className="hover:bg-slate-50">
                                    {canBulkAction ? <td className="w-12 px-4 py-4"><Checkbox checked={selection.isSelected(payment.id)} onCheckedChange={(checked) => selection.toggleOne(payment.id, checked === true)} aria-label={`Select transaction ${payment.payment_no}`} /></td> : null}
                                    <td className="px-4 py-4 font-semibold text-slate-900">{payment.payment_no}</td>
                                    <td className="px-4 py-4 text-slate-600">{formatDate(payment.paid_at || payment.created_at)}</td>
                                    <td className="max-w-[260px] px-4 py-4"><CustomerRelatedRecord payment={payment} /></td>
                                    <td className="px-4 py-4 text-slate-600">
                                        {payment.display_type || titleCase(payment.type === "deposit" ? "advance" : payment.type)}
                                    </td>
                                    <td className="px-4 py-4 text-slate-600">{formatPaymentMethod(payment.method)}</td>
                                    <td className={`px-4 py-4 font-semibold ${payment.direction === "debit" ? "text-rose-600" : "text-slate-900"}`}>
                                        {(payment.direction === "debit" ? "-" : "+") + formatMoney(payment.amount, payment.currency)}
                                    </td>
                                    <td className="px-4 py-4"><Badge value={payment.status} /></td>
                                    <td className="px-4 py-4 text-slate-600">{payment.receiver || "-"}</td>
                                    <td className="px-4 py-4">
                                        <div className="flex items-center justify-center gap-1.5">
                                            <TableViewButton title="View payment details" onClick={() => setDetailsPayment(payment)}>
                                                View
                                            </TableViewButton>
                                            <CommonListDropdown
                                                button={<TableMoreButton title="More payment actions" />}
                                                position="bottom"
                                                width="w-[210px]"
                                                items={rowActions(payment)}
                                            />
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <DataTablePagination
                    meta={meta}
                    page={page}
                    setPage={(value) => { selection.clearSelection(); setPage(value); }}
                    loading={loading}
                    perPage={perPage}
                    onPerPageChange={(value) => {
                        selection.clearSelection();
                        setPerPage(Number(value));
                        setPage(1);
                    }}
                />
            </div>

            <PaymentDetailsModal
                open={Boolean(detailsPayment)}
                payment={detailsPayment}
                canVoid={can("transactions-void")}
                canRefund={can("refunds")}
                showSourceLink={Boolean(detailsPayment?.related_record?.url)}
                onClose={() => setDetailsPayment(null)}
                onPrint={() => paymentTransactionService.printReceipt(detailsPayment.id).catch(() => toastNotify.error("Unable to open receipt."))}
                onDownload={() => paymentTransactionService.downloadReceipt(detailsPayment.id, detailsPayment.payment_no).catch(() => toastNotify.error("Unable to download receipt."))}
                onVoid={() => setVoidTarget(detailsPayment)}
                onRefund={() => {
                    setRefundErrors({});
                    setRefundTarget(detailsPayment);
                }}
            />

            <InvoiceQuickViewModal
                open={Boolean(invoiceViewId)}
                invoiceId={invoiceViewId}
                onClose={() => setInvoiceViewId(null)}
            />

            <VoidPaymentModal
                open={Boolean(voidTarget)}
                payment={voidTarget}
                saving={voiding}
                onClose={() => setVoidTarget(null)}
                onConfirm={confirmVoid}
            />

            <RefundPaymentModal
                open={Boolean(refundTarget)}
                payment={refundTarget}
                saving={refunding}
                errors={refundErrors}
                onClose={() => setRefundTarget(null)}
                onSubmit={issueRefund}
            />

            <ReceivePaymentModal
                open={receiveOpen}
                saving={receiving}
                errors={receiveErrors}
                onClose={() => setReceiveOpen(false)}
                onSubmit={collectReceivePayment}
            />

            <ConfirmAlertModal {...confirmModal} />
        </div>
    );
}
