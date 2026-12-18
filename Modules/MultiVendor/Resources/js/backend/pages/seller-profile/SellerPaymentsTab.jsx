import { useEffect, useState } from "react";

import DataTable from "@backend/components/table/DataTable";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerService } from "../../services/sellerService";

const money = (value, currency = null) =>
    formatCurrency(value, currency);
const dateTime = (value) => (value ? formatDateTime(value) : "—");
const initialResult = { items: [], meta: {} };

export default function SellerPaymentsTab({ sellerId }) {
    const [summary, setSummary] = useState({});
    const [transactions, setTransactions] = useState(initialResult);
    const [payouts, setPayouts] = useState(initialResult);
    const [transactionCursor, setTransactionCursor] = useState(null);
    const [payoutCursor, setPayoutCursor] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadingTransactions, setLoadingTransactions] = useState(false);
    const [loadingPayouts, setLoadingPayouts] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        Promise.all([
            sellerService.financeSummaryFor(sellerId),
            sellerService.transactions(sellerId, { per_page: 15 }),
            sellerService.payoutsFor(sellerId, { per_page: 15 }),
        ])
            .then(([summaryResponse, transactionResponse, payoutResponse]) => {
                if (!active) return;
                setSummary(summaryResponse.data.data || {});
                setTransactions(transactionResponse.data.data || initialResult);
                setPayouts(payoutResponse.data.data || initialResult);
            })
            .catch(() => active && setError("Unable to load seller payment information."))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [sellerId]);

    const loadMoreTransactions = async () => {
        const nextCursor = transactions.meta?.next_cursor;
        if (!nextCursor) return;
        setLoadingTransactions(true);
        try {
            const { data } = await sellerService.transactions(sellerId, {
                cursor: nextCursor,
                per_page: 15,
            });
            const next = data.data || initialResult;
            setTransactions((current) => ({
                items: [...current.items, ...next.items],
                meta: next.meta,
            }));
            setTransactionCursor(nextCursor);
        } finally {
            setLoadingTransactions(false);
        }
    };
    const loadMorePayouts = async () => {
        const nextCursor = payouts.meta?.next_cursor;
        if (!nextCursor) return;
        setLoadingPayouts(true);
        try {
            const { data } = await sellerService.payoutsFor(sellerId, {
                cursor: nextCursor,
                per_page: 15,
            });
            const next = data.data || initialResult;
            setPayouts((current) => ({ items: [...current.items, ...next.items], meta: next.meta }));
            setPayoutCursor(nextCursor);
        } finally {
            setLoadingPayouts(false);
        }
    };

    if (error) return <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>;

    return (
        <div className="space-y-5">
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Stat label="Available balance" value={money(summary.available_balance, summary.currency)} />
                <Stat label="Pending balance" value={money(summary.pending_balance, summary.currency)} />
                <Stat label="Gross sales" value={money(summary.gross_sales, summary.currency)} />
                <Stat label="Platform commission" value={money(summary.platform_commission, summary.currency)} />
            </section>

            <section>
                <h2 className="mb-3 text-base font-bold text-slate-900">Transactions</h2>
                <DataTable
                    columns={["Reference", "Type", "Gross", "Commission", "Seller amount", "Date"]}
                    data={transactions.items}
                    loading={loading}
                    notFoundMessage="No seller transactions found."
                    renderRow={(item) => (
                        <tr key={item.id} className="border-t border-slate-100 text-sm">
                            <td className="p-4">{item.order_number || item.payout_number || "—"}</td>
                            <td className="p-4 capitalize">{String(item.entry_type).replaceAll("_", " ")}</td>
                            <td className="p-4">{money(item.gross_amount, item.currency)}</td>
                            <td className="p-4">{money(item.commission_amount, item.currency)}</td>
                            <td className="p-4 font-medium">{money(item.amount, item.currency)}</td>
                            <td className="p-4 text-slate-500">{dateTime(item.occurred_at)}</td>
                        </tr>
                    )}
                    footer={
                        <DataTablePagination
                            type="loadMoreButton"
                            meta={transactions.meta}
                            cursor={transactionCursor}
                            loading={loadingTransactions}
                            hasMore={Boolean(transactions.meta?.next_cursor)}
                            loadMore={loadMoreTransactions}
                        />
                    }
                />
            </section>

            <section>
                <h2 className="mb-3 text-base font-bold text-slate-900">Payout history</h2>
                <DataTable
                    columns={["Payout", "Method", "Amount", "Status", "Requested", "Paid"]}
                    data={payouts.items}
                    loading={loading}
                    notFoundMessage="No payout requests found."
                    renderRow={(item) => (
                        <tr key={item.id} className="border-t border-slate-100 text-sm">
                            <td className="p-4 font-medium">{item.payout_number}</td>
                            <td className="p-4">{item.method?.label || item.payment_method || "—"}</td>
                            <td className="p-4 font-medium">{money(item.amount, item.currency)}</td>
                            <td className="p-4 capitalize">{item.status}</td>
                            <td className="p-4 text-slate-500">{dateTime(item.requested_at)}</td>
                            <td className="p-4 text-slate-500">{dateTime(item.paid_at)}</td>
                        </tr>
                    )}
                    footer={
                        <DataTablePagination
                            type="loadMoreButton"
                            meta={payouts.meta}
                            cursor={payoutCursor}
                            loading={loadingPayouts}
                            hasMore={Boolean(payouts.meta?.next_cursor)}
                            loadMore={loadMorePayouts}
                        />
                    }
                />
            </section>
        </div>
    );
}

function Stat({ label, value }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-2 text-xl font-bold text-slate-900">{value}</p>
        </div>
    );
}
