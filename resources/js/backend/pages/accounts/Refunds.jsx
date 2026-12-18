import { CheckCircle2, Download, Eye, Printer, RotateCcw, Wallet, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import { usePaymentMethods } from "@backend/components/input/payment";
import RelatedRecord from "@backend/components/input/RelatedRecord";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import { ROUTES } from "@backend/lib/routes";
import { paymentTransactionService } from "@backend/services/paymentTransactionService";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";
import { toastNotify } from "@backend/utils/toast";

import PaymentDetailsModal from "./components/PaymentDetailsModal";
import {
    Badge,
    formatDate,
    formatMoney,
    PageHeader,
    StatCard,
} from "./shared";

const statusOptions = [
    { label: "All Statuses", value: "" },
    { label: "Completed", value: "completed" },
    { label: "Cancelled", value: "cancelled" },
    { label: "Failed", value: "failed" },
];

function CustomerRelatedTransaction({ refund, onViewOriginalPayment }) {
    const customerRecord = refund.customer_id
        ? {
            value: String(refund.customer_id),
            label: refund.customer_name || `Customer #${refund.customer_id}`,
            url: ROUTES.customers.profile(refund.customer_id),
        }
        : null;
    const documentRecord = refund.invoice_id
        ? {
            value: String(refund.invoice_id),
            label: refund.invoice_no || `Invoice #${refund.invoice_id}`,
            url: ROUTES.invoice.details(refund.invoice_id),
        }
        : refund.related_record || null;
    const documentLabel = refund.invoice_id ? "Invoice" : "Order";

    return (
        <div className="min-w-0 space-y-1">
            <RelatedRecord
                record={customerRecord}
                emptyText={refund.customer_name || "No customer"}
                showDescription={false}
            />

            {documentRecord ? (
                <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 text-xs text-slate-400">{documentLabel}:</span>
                    <RelatedRecord
                        record={documentRecord}
                        className="text-xs"
                        showDescription={false}
                    />
                </div>
            ) : (
                <p className="text-xs text-slate-400">No linked document</p>
            )}
        </div>
    );
}

export default function Refunds() {
    const { methods: paymentMethods } = usePaymentMethods("refund");
    const methodOptions = useMemo(() => [
        { label: "All Methods", value: "" },
        ...paymentMethods.map(({ label, value }) => ({ label, value })),
    ], [paymentMethods]);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [method, setMethod] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState([]);
    const [stats, setStats] = useState({});
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [detailsPayment, setDetailsPayment] = useState(null);

    const params = useMemo(() => ({
        type: "refund",
        search: search || undefined,
        status: status || undefined,
        method: method || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        per_page: 15,
    }), [dateFrom, dateTo, method, page, search, status]);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const response = await paymentTransactionService.list(params);
            setRows(response.data || []);
            setStats(response.stats?.types?.refund || {});
            setMeta(response.meta || {});
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Unable to load refunds.");
        } finally {
            setLoading(false);
        }
    }, [params]);

    useEffect(() => {
        const timeout = window.setTimeout(load, search ? 300 : 0);
        return () => window.clearTimeout(timeout);
    }, [load, search]);

    useEffect(() => {
        setPage(1);
    }, [dateFrom, dateTo, method, search, status]);

    const filterValues = useMemo(() => ({
        search,
        date_from: dateFrom,
        date_to: dateTo,
        method,
        status,
    }), [dateFrom, dateTo, method, search, status]);

    const updateFilters = (updater) => {
        const next = typeof updater === "function" ? updater(filterValues) : updater;
        setSearch(next.search ?? "");
        setDateFrom(next.date_from ?? "");
        setDateTo(next.date_to ?? "");
        setMethod(next.method ?? "");
        setStatus(next.status ?? "");
    };

    const resetFilters = () => {
        updateFilters({ search: "", date_from: "", date_to: "", method: "", status: "" });
        setPage(1);
    };

    const printReceipt = (refund) => paymentTransactionService.printReceipt(refund.id)
        .catch(() => toastNotify.error("Unable to open the refund receipt."));

    const downloadReceipt = (refund) => paymentTransactionService.downloadReceipt(refund.id, refund.payment_no)
        .catch(() => toastNotify.error("Unable to download the refund receipt."));

    const viewOriginalPayment = async (refund) => {
        if (!refund.original_payment_id) return;

        try {
            setDetailsPayment(await paymentTransactionService.show(refund.original_payment_id));
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Unable to load the original payment.");
        }
    };

    const cards = [
        { title: "Total Refunds", value: stats.total_count || 0, subtitle: "All processed refund records", icon: Wallet, tone: "slate" },
        { title: "Completed", value: stats.completed_count || 0, subtitle: "Money returned to customers", icon: CheckCircle2, tone: "emerald" },
        { title: "Cancelled", value: stats.cancelled_count || 0, subtitle: "Reversed refund records", icon: XCircle, tone: "rose" },
    ];

    return (
        <div className="min-h-screen">
            <PageHeader
                icon={RotateCcw}
                title="Refunds"
                subtitle="Audit customer refunds linked to their original completed payment or advance."
            />

            <div className="mb-6 grid gap-4 md:grid-cols-3">
                {cards.map((card) => <StatCard key={card.title} {...card} />)}
            </div>

            <DataTableFilters
                variant="dropdown"
                title="Refund List"
                fields={[
                    { name: "search", type: "search", placeholder: "Search refund, original payment, invoice or customer", showInToolbar: true },
                    { name: "date_from", type: "date", label: "Date From", placeholder: "From date" },
                    { name: "date_to", type: "date", label: "Date To", placeholder: "To date" },
                    { name: "method", type: "select", label: "Payment Method", placeholder: "All Methods", options: methodOptions.filter((option) => option.value) },
                    { name: "status", type: "select", label: "Status", placeholder: "All Statuses", options: statusOptions.filter((option) => option.value) },
                ]}
                filters={filterValues}
                setFilters={updateFilters}
                manual={false}
                onReset={resetFilters}
                debounceMs={400}
            />
            <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report">
                {error ? <div className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div> : null}

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500">
                            <tr>
                                <th className="px-4 py-3 font-semibold">Refund No.</th>
                                <th className="px-4 py-3 font-semibold">Customer / Related Transaction</th>
                                <th className="px-4 py-3 font-semibold">Date</th>
                                <th className="px-4 py-3 font-semibold">Method</th>
                                <th className="px-4 py-3 font-semibold">Reason</th>
                                <th className="px-4 py-3 text-right font-semibold">Amount</th>
                                <th className="px-4 py-3 font-semibold">Status</th>
                                <th className="px-4 py-3 text-center font-semibold">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">Loading refunds...</td></tr>
                            ) : rows.length === 0 ? (
                                <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No refund transactions found.</td></tr>
                            ) : rows.map((refund) => (
                                <tr key={refund.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-4 font-semibold text-slate-900">{refund.payment_no}</td>
                                    <td className="max-w-[290px] px-4 py-4">
                                        <CustomerRelatedTransaction refund={refund} onViewOriginalPayment={viewOriginalPayment} />
                                    </td>
                                    <td className="px-4 py-4 text-slate-600">{formatDate(refund.paid_at || refund.created_at)}</td>
                                    <td className="max-w-[220px] px-4 py-4">
                                        <p className="font-medium text-slate-700">{formatPaymentMethod(refund.method)}</p>
                                        <p className="truncate text-xs text-slate-400">{refund.refund_destination || "Destination not recorded"}</p>
                                        <p className="truncate text-xs text-slate-400">{refund.reference_no || "No reference"}</p>
                                    </td>
                                    <td className="max-w-[230px] px-4 py-4"><p className="line-clamp-2 text-slate-600">{refund.note || "-"}</p></td>
                                    <td className="px-4 py-4 text-right font-bold text-rose-600">{formatMoney(refund.amount, refund.currency)}</td>
                                    <td className="px-4 py-4"><Badge value={refund.status} /></td>
                                    <td className="px-4 py-4">
                                        <div className="flex justify-center gap-1.5">
                                            <TableViewButton title="View refund details" onClick={() => setDetailsPayment(refund)}>View</TableViewButton>
                                            <CommonListDropdown
                                                button={<TableMoreButton title="More refund actions" />}
                                                width="w-[205px]"
                                                items={[
                                                    { label: "Print Refund Receipt", iconComponent: <Printer size={15} />, onClick: () => printReceipt(refund) },
                                                    { label: "Download Receipt PDF", iconComponent: <Download size={15} />, onClick: () => downloadReceipt(refund) },
                                                ]}
                                            />
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <DataTablePagination type="paginate" meta={meta} page={page} setPage={setPage} loading={loading} perPage={15} />
            </div>

            <PaymentDetailsModal
                open={Boolean(detailsPayment)}
                payment={detailsPayment}
                canVoid={false}
                canRefund={false}
                onClose={() => setDetailsPayment(null)}
                onPrint={() => printReceipt(detailsPayment)}
                onDownload={() => downloadReceipt(detailsPayment)}
            />
        </div>
    );
}
