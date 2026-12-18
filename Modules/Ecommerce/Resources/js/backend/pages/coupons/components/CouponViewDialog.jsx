import { ExternalLink, History } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { ROUTES } from "@backend/lib/routes";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { ecommerceCouponService } from "../../../services/ecommerceCouponService";

const emptyHistory = { items: [], meta: {}, summary: null };
const emptyFilters = { search: "", status: "", date_from: "", date_to: "" };
const usageFilterFields = [
    {
        name: "search",
        type: "search",
        placeholder: "Search order or customer…",
        showInToolbar: true,
        toolbarClassName: "sm:w-64",
    },
    {
        name: "status",
        type: "select",
        label: "Status",
        placeholder: "All statuses",
        options: [
            { value: "applied", label: "Applied" },
            { value: "released", label: "Released" },
        ],
    },
    {
        name: "used_range",
        type: "date-range",
        label: "Used date",
        startName: "date_from",
        endName: "date_to",
        placeholder: "Select used date range",
    },
];

export default function CouponViewDialog({ coupon, open, onOpenChange }) {
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);
    const [history, setHistory] = useState(emptyHistory);
    const [filters, setFilters] = useState(emptyFilters);
    const [appliedFilters, setAppliedFilters] = useState(emptyFilters);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        if (!open || !coupon?.id) return undefined;

        let active = true;
        setLoading(true);
        setError("");

        ecommerceCouponService
            .usages(coupon.id, {
                page,
                per_page: perPage,
                search: appliedFilters.search.trim() || undefined,
                status: appliedFilters.status || undefined,
                date_from: appliedFilters.date_from || undefined,
                date_to: appliedFilters.date_to || undefined,
            })
            .then(({ data }) => {
                if (active) setHistory(data.data);
            })
            .catch(() => {
                if (active) setError("Unable to load coupon usage history.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [
        appliedFilters.date_from,
        appliedFilters.date_to,
        appliedFilters.search,
        appliedFilters.status,
        coupon?.id,
        open,
        page,
        perPage,
        revision,
    ]);

    const applyFilters = (nextFilters) => {
        setAppliedFilters(nextFilters);
        setPage(1);
    };

    const resetFilters = () => {
        setFilters(emptyFilters);
        setAppliedFilters(emptyFilters);
        setPage(1);
    };

    const handleOpenChange = (nextOpen) => {
        if (!nextOpen) {
            setPage(1);
            setPerPage(15);
            setHistory(emptyHistory);
            setFilters(emptyFilters);
            setAppliedFilters(emptyFilters);
            setError("");
        }
        onOpenChange(nextOpen);
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="flex max-h-[90vh] w-[min(1100px,calc(100vw-2rem))] max-w-none flex-col overflow-hidden">
                <DialogHeader>
                    <DialogTitle>{coupon?.code || "Coupon details"}</DialogTitle>
                    {coupon?.name ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">{coupon.name}</p>
                    ) : null}
                </DialogHeader>

                <div className="overflow-y-auto pr-1">
                    <dl className="grid gap-3 pb-5 sm:grid-cols-2 lg:grid-cols-4">
                        <SummaryItem
                            label="Total usages"
                            value={history.summary?.total_usages ?? (loading ? "…" : 0)}
                        />
                        <SummaryItem
                            label="Applied"
                            value={history.summary?.applied_usages ?? (loading ? "…" : 0)}
                        />
                        <SummaryItem
                            label="Last used"
                            value={
                                history.summary?.last_used_at
                                    ? formatDateTime(history.summary.last_used_at)
                                    : loading
                                      ? "…"
                                      : "Never used"
                            }
                        />
                        <SummaryItem
                            label="Applied discount"
                            value={
                                history.summary
                                    ? formatCurrency(
                                          history.summary.applied_discount,
                                          coupon?.currency
                                      )
                                    : loading
                                      ? "…"
                                      : formatCurrency(0, coupon?.currency)
                            }
                        />
                    </dl>

                    <div className="relative rounded-xl border common-border-color">
                        <DataTableFilters
                            variant="dropdown"
                            title={
                                <div className="flex items-center gap-2">
                                    <History className="size-4 text-slate-500" />
                                    <h3 className="font-semibold text-slate-900 dark:text-white">
                                        Usage history
                                    </h3>
                                </div>
                            }
                            fields={usageFilterFields}
                            filters={filters}
                            setFilters={setFilters}
                            manual={false}
                            debounceMs={350}
                            onSearch={applyFilters}
                            onReset={resetFilters}
                            className="rounded-none border-0 border-b px-4 py-3 shadow-none"
                        />

                        {error ? (
                            <div className="p-6 text-center text-sm text-red-600">
                                {error}{" "}
                                <button
                                    type="button"
                                    className="font-semibold underline"
                                    onClick={() => setRevision((current) => current + 1)}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : (
                            <Table className="min-w-[960px] table-fixed">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-[22%]">Customer</TableHead>
                                        <TableHead className="w-[17%]">Order</TableHead>
                                        <TableHead className="w-[24%]">Products</TableHead>
                                        <TableHead className="w-[12%]">Order total</TableHead>
                                        <TableHead className="w-[11%]">Discount</TableHead>
                                        <TableHead className="w-[14%]">Used at</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {loading ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="py-10 text-center">
                                                Loading usage history…
                                            </TableCell>
                                        </TableRow>
                                    ) : history.items.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={6}
                                                className="py-10 text-center text-slate-500"
                                            >
                                                This coupon has not been used in an order yet.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        history.items.map((usage) => (
                                            <UsageRow key={usage.id} usage={usage} />
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        )}

                        <DataTablePagination
                            type="paginate"
                            meta={history.meta}
                            page={page}
                            setPage={setPage}
                            loading={loading}
                            perPage={perPage}
                            perPageOptions={[15, 25, 50]}
                            onPerPageChange={(value) => {
                                setPerPage(value);
                                setPage(1);
                            }}
                        />
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function SummaryItem({ label, value }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {label}
            </dt>
            <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-white">
                {value || "—"}
            </dd>
        </div>
    );
}

function UsageRow({ usage }) {
    const shippingDiscount = Number(usage.shipping_discount || 0);
    const firstProduct = usage.products?.[0];
    const remainingProducts = Math.max(0, (usage.products?.length || 0) - 1);

    return (
        <TableRow>
            <TableCell className="max-w-0 whitespace-normal py-3">
                {usage.customer_id ? (
                    <Link
                        to={ROUTES.customers.profile(usage.customer_id)}
                        title={`Open ${usage.customer_name || "customer"} profile`}
                        className="block truncate font-semibold text-cPrimary600 hover:underline"
                    >
                        {usage.customer_name || `Customer #${usage.customer_id}`}
                    </Link>
                ) : (
                    <p
                        title={usage.customer_name || "Guest customer"}
                        className="truncate font-medium text-slate-800 dark:text-white"
                    >
                        {usage.customer_name || "Guest customer"}
                    </p>
                )}
                {usage.customer_email ? (
                    <p title={usage.customer_email} className="mt-0.5 truncate text-xs text-slate-500">
                        {usage.customer_email}
                    </p>
                ) : null}
                {usage.customer_phone ? (
                    <p title={usage.customer_phone} className="truncate text-xs text-slate-500">
                        {usage.customer_phone}
                    </p>
                ) : null}
                {!usage.customer_email && !usage.customer_phone ? (
                    <p className="mt-0.5 text-xs text-slate-400">No contact information</p>
                ) : null}
            </TableCell>
            <TableCell className="max-w-0">
                <Link
                    to={`/admin/ecommerce/orders/${usage.order_id}`}
                    title={`Open order ${usage.order_number}`}
                    className="flex max-w-full items-center gap-1 font-semibold text-cPrimary600 hover:underline"
                >
                    <span className="truncate">{usage.order_number}</span>
                    <ExternalLink className="size-3.5 shrink-0" />
                </Link>
            </TableCell>
            <TableCell className="max-w-0 whitespace-normal py-3">
                {firstProduct ? (
                    <div>
                        <p
                            title={`${firstProduct.name} × ${firstProduct.quantity}`}
                            className="truncate font-medium text-slate-800 dark:text-white"
                        >
                            {firstProduct.name} × {firstProduct.quantity}
                        </p>
                        {remainingProducts > 0 ? (
                            <p className="mt-0.5 text-xs font-medium text-cPrimary600">
                                +{remainingProducts} more{" "}
                                {remainingProducts === 1 ? "product" : "products"}
                            </p>
                        ) : null}
                    </div>
                ) : (
                    <span className="text-slate-400">Order items unavailable</span>
                )}
            </TableCell>
            <TableCell className="font-semibold">
                {formatCurrency(usage.grand_total, usage.currency)}
            </TableCell>
            <TableCell className="font-semibold">
                <p className="text-emerald-600">−{formatCurrency(usage.amount, usage.currency)}</p>
                {shippingDiscount > 0 ? (
                    <p className="text-xs font-normal text-slate-500">
                        Shipping: −{formatCurrency(shippingDiscount, usage.currency)}
                    </p>
                ) : null}
            </TableCell>
            <TableCell className="whitespace-normal py-3">
                <p>{usage.created_at ? formatDateTime(usage.created_at) : "—"}</p>
                <span
                    className={`mt-1.5 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                        usage.released_at
                            ? "bg-slate-100 text-slate-600"
                            : "bg-emerald-100 text-emerald-700"
                    }`}
                >
                    {usage.released_at ? "Released" : "Applied"}
                </span>
            </TableCell>
        </TableRow>
    );
}
