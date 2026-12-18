import {
    CheckCircle2,
    Clock3,
    RefreshCw,
    Search,
    Star,
    Trash2,
    XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";
import { businessShowcaseReviewService } from "../../services/businessShowcaseService";

const statusOptions = [
    { value: "", label: "All Reviews", icon: Star, active: "border-cPrimary600 bg-cPrimary50 text-cPrimary700" },
    { value: "pending", label: "Pending", icon: Clock3, active: "border-amber-400 bg-amber-50 text-amber-700" },
    { value: "approved", label: "Approved", icon: CheckCircle2, active: "border-emerald-400 bg-emerald-50 text-emerald-700" },
    { value: "rejected", label: "Rejected", icon: XCircle, active: "border-rose-400 bg-rose-50 text-rose-700" },
];

const statusStyles = {
    pending: "bg-amber-100 text-amber-700 ring-amber-200",
    approved: "bg-emerald-100 text-emerald-700 ring-emerald-200",
    rejected: "bg-rose-100 text-rose-700 ring-rose-200",
};

const reviewCountKey = (status) => status || "all";

function ReviewSkeleton() {
    return <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 dark:border-cDarkCharcoal dark:bg-cDarkView">
        <div className="flex gap-4"><div className="h-16 w-16 rounded-xl bg-slate-200 dark:bg-slate-700" /><div className="flex-1 space-y-3"><div className="h-4 w-52 rounded bg-slate-200 dark:bg-slate-700" /><div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800" /><div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" /></div></div>
    </div>;
}

export default function BusinessShowcaseReviewList() {
    const can = useCan();
    const [searchParams] = useSearchParams();
    const [items, setItems] = useState([]);
    const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [loading, setLoading] = useState(true);
    const [updatingId, setUpdatingId] = useState(null);
    const [filters, setFilters] = useState(() => {
        const status = searchParams.get("status");

        return {
            search: "",
            status: ["pending", "approved", "rejected"].includes(status) ? status : "",
            page: 1,
            per_page: 15,
        };
    });

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await businessShowcaseReviewService.list(filters);
            const data = response.data?.data || {};
            setItems(data.items || []);
            setMeta(data.meta || {});
            setCounts(data.counts || { all: 0, pending: 0, approved: 0, rejected: 0 });
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Reviews could not be loaded.");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        const timer = setTimeout(load, 250);
        return () => clearTimeout(timer);
    }, [load]);

    useEffect(() => {
        const status = searchParams.get("status");
        const nextStatus = ["pending", "approved", "rejected"].includes(status) ? status : "";

        setFilters((current) => current.status === nextStatus
            ? current
            : { ...current, status: nextStatus, page: 1 });
    }, [searchParams]);

    const changeStatusFilter = (status) => {
        setFilters((current) => ({ ...current, status, page: 1 }));
    };

    const updateStatus = async (id, status) => {
        setUpdatingId(id);
        try {
            await businessShowcaseReviewService.updateStatus(id, status);
            toastNotify.success(`Review marked as ${status}.`);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Review status could not be updated.");
        } finally {
            setUpdatingId(null);
        }
    };

    const remove = async (id) => {
        if (!window.confirm("Delete this review permanently?")) return;

        setUpdatingId(id);
        try {
            await businessShowcaseReviewService.destroy(id);
            toastNotify.success("Review deleted.");
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Review could not be deleted.");
        } finally {
            setUpdatingId(null);
        }
    };

    return <div className="space-y-6 p-1">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15"><Star size={22} fill="currentColor" /></div>
                <div><h1 className="text-2xl font-bold text-slate-900 dark:text-white">Product Reviews</h1><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Review and moderate customer feedback before it appears publicly.</p></div>
            </div>
            <Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} /> Refresh</Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {statusOptions.map(({ value, label, icon: Icon, active }) => {
                const selected = filters.status === value;
                return <button key={value || "all"} type="button" onClick={() => changeStatusFilter(value)} className={`flex items-center justify-between rounded-xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-cDarkCharcoal dark:bg-cDarkView ${selected ? active : "border-slate-200 text-slate-700 dark:text-slate-200"}`}>
                    <div><p className="text-xs font-semibold uppercase tracking-wide opacity-70">{label}</p><strong className="mt-1 block text-2xl">{counts[reviewCountKey(value)] || 0}</strong></div>
                    <Icon size={22} />
                </button>;
            })}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView/40">
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-white p-4 dark:border-cDarkCharcoal dark:bg-cDarkView sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-500"><strong className="text-slate-800 dark:text-white">{meta.total || 0}</strong> {Number(meta.total || 0) === 1 ? "review" : "reviews"}</p>
                <label className="relative w-full sm:max-w-md"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} /><input className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-cPrimary600 focus:ring-2 focus:ring-cPrimary600/10 dark:border-cDarkCharcoal dark:bg-cDarkView" placeholder="Search customer, email, product or review..." value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value, page: 1 }))} /></label>
            </div>

            <div className="space-y-4 p-4">
                {loading ? Array.from({ length: 3 }, (_, index) => <ReviewSkeleton key={index} />) : null}

                {!loading && !items.length ? <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-cDarkCharcoal dark:bg-cDarkView"><div><div className="mx-auto grid size-14 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><Star size={26} /></div><h2 className="mt-4 font-semibold text-slate-800 dark:text-white">No reviews found</h2><p className="mt-1 text-sm text-slate-500">Try another search or review status.</p></div></div> : null}

                {!loading ? items.map((item) => {
                    const busy = updatingId === item.id;
                    return <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow-md dark:border-cDarkCharcoal dark:bg-cDarkView">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0">
                                <a href={`/products/${item.product?.slug}`} target="_blank" rel="noreferrer" className="line-clamp-2 font-semibold text-cPrimary700 hover:underline dark:text-cPrimary400">{item.product?.name || "Deleted product"}</a>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400"><strong className="font-medium text-slate-700 dark:text-slate-200">{item.reviewer_name}</strong><span aria-hidden="true">•</span><span>{item.reviewer_email}</span><span aria-hidden="true">•</span><time>{item.created_at}</time></div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                {can("business-showcase-reviews-moderate") ? <select aria-label={`Status for review from ${item.reviewer_name}`} value={item.status} disabled={busy} onChange={(event) => updateStatus(item.id, event.target.value)} className={`h-9 w-36 rounded-lg border px-3 text-sm font-semibold capitalize outline-none transition focus:ring-2 focus:ring-cPrimary600/20 ${statusStyles[item.status] || statusStyles.pending}`}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select> : <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${statusStyles[item.status] || statusStyles.pending}`}>{item.status}</span>}
                                {can("business-showcase-reviews-delete") ? <Button size="icon-sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" aria-label={`Delete review from ${item.reviewer_name}`} disabled={busy} onClick={() => remove(item.id)}><Trash2 /></Button> : null}
                            </div>
                        </div>
                        <div className="mt-4 flex items-center gap-2"><div className="flex text-amber-400">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < item.rating ? "currentColor" : "none"} />)}</div><strong className="text-sm text-slate-700 dark:text-slate-200">{item.rating}.0</strong></div>
                        <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600 dark:bg-slate-900/40 dark:text-slate-300">{item.review}</p>
                    </article>;
                }) : null}
            </div>

            <DataTablePagination meta={meta} page={filters.page} setPage={(page) => setFilters((current) => ({ ...current, page }))} loading={loading} perPage={filters.per_page} onPerPageChange={(perPage) => setFilters((current) => ({ ...current, per_page: perPage, page: 1 }))} perPageOptions={[15, 25, 50]} className="bg-white dark:bg-cDarkView" />
        </div>
    </div>;
}
