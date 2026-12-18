import { Building2, Eye, FileCheck2, Loader2, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { b2bWholesaleService } from "../services/b2bWholesaleService";
import B2BWholesaleApplicationReviewModal from "./B2BWholesaleApplicationReviewModal";

const inputClass =
    "min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";
const emptyMeta = { current_page: 1, last_page: 1, total: 0, from: 0, to: 0 };

export default function B2BWholesaleApplicationManager() {
    const [items, setItems] = useState([]);
    const [options, setOptions] = useState({ statuses: [], groups: [], counts: {} });
    const [filters, setFilters] = useState({ search: "", status: "", per_page: 15 });
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState(emptyMeta);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [selected, setSelected] = useState(null);

    const load = useCallback(
        async (nextPage = page, nextFilters = filters) => {
            setLoading(true);
            try {
                const response = await b2bWholesaleService.applications({
                    page: nextPage,
                    ...nextFilters,
                });
                const payload = response.data?.data || {};
                setItems(payload.items || []);
                setMeta(payload.meta || emptyMeta);
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Failed to load applications.");
            } finally {
                setLoading(false);
            }
        },
        [page, filters]
    );

    const loadOptions = useCallback(async () => {
        try {
            const response = await b2bWholesaleService.applicationOptions();
            setOptions(response.data?.data || { statuses: [], groups: [], counts: {} });
        } catch {
            toastNotify.error("Failed to load application options.");
        }
    }, []);

    useEffect(() => {
        loadOptions();
    }, [loadOptions]);
    useEffect(() => {
        load(page, filters);
    }, [page]);

    const applyFilters = (nextFilters) => {
        setFilters(nextFilters);
        if (page === 1) load(1, nextFilters);
        else setPage(1);
    };

    const review = async (payload) => {
        setSaving(true);
        try {
            const response = await b2bWholesaleService.reviewApplication(selected.id, payload);
            toastNotify.success(response.data?.message || "Application updated.");
            setSelected(null);
            await Promise.all([load(page, filters), loadOptions()]);
        } catch (error) {
            throw error;
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div>
                <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                    Wholesale applications
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Review business details and approve wholesale access for existing customers.
                </p>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Summary label="Pending review" value={options.counts?.pending || 0} tone="amber" />
                <Summary label="In review" value={options.counts?.in_review || 0} tone="blue" />
                <Summary
                    label="Information required"
                    value={options.counts?.information_required || 0}
                    tone="rose"
                />
                <Summary label="Approved" value={options.counts?.approved || 0} tone="emerald" />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView">
                <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-[1fr_190px_auto] dark:border-slate-700">
                    <label className="relative">
                        <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                        <input
                            className={`${inputClass} w-full pl-9`}
                            value={filters.search}
                            onChange={(event) =>
                                setFilters((current) => ({
                                    ...current,
                                    search: event.target.value,
                                }))
                            }
                            onKeyDown={(event) => event.key === "Enter" && applyFilters(filters)}
                            placeholder="Search application, business or customer..."
                        />
                    </label>
                    <select
                        className={inputClass}
                        value={filters.status}
                        onChange={(event) =>
                            applyFilters({ ...filters, status: event.target.value })
                        }
                    >
                        <option value="">All statuses</option>
                        {options.statuses?.map((status) => (
                            <option key={status.value} value={status.value}>
                                {status.label}
                            </option>
                        ))}
                    </select>
                    <Button type="button" variant="outline" onClick={() => applyFilters(filters)}>
                        Search
                    </Button>
                </div>

                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Application</TableHead>
                            <TableHead>Business</TableHead>
                            <TableHead>Customer</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={6} className="py-14 text-center">
                                    <Loader2 className="mx-auto size-5 animate-spin text-slate-400" />
                                </TableCell>
                            </TableRow>
                        ) : items.length ? (
                            items.map((application) => (
                                <TableRow key={application.id}>
                                    <TableCell>
                                        <p className="font-medium">
                                            {application.application_number}
                                        </p>
                                        <p className="text-xs text-slate-400">
                                            {formatDate(application.submitted_at)}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        <p className="font-medium">{application.company_name}</p>
                                        <p className="text-xs capitalize text-slate-400">
                                            {application.business_type}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        <p>{application.customer?.name || "—"}</p>
                                        <p className="text-xs text-slate-400">
                                            {application.customer?.phone ||
                                                application.customer?.email ||
                                                "—"}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        {[application.city, application.country]
                                            .filter(Boolean)
                                            .join(", ") || "—"}
                                    </TableCell>
                                    <TableCell>
                                        <Status value={application.status} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            title="Review application"
                                            onClick={() => setSelected(application)}
                                        >
                                            <Eye size={16} />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={6} className="py-14 text-center">
                                    <FileCheck2 className="mx-auto mb-2 size-8 text-slate-300" />
                                    <p className="text-sm text-slate-500">
                                        No wholesale applications found.
                                    </p>
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
                <DataTablePagination
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={filters.per_page}
                    onPerPageChange={(value) =>
                        applyFilters({ ...filters, per_page: Number(value) || 15 })
                    }
                />
            </div>

            <B2BWholesaleApplicationReviewModal
                open={Boolean(selected)}
                application={selected}
                groups={options.groups || []}
                saving={saving}
                onClose={() => setSelected(null)}
                onSubmit={review}
            />
        </div>
    );
}

function Summary({ label, value, tone }) {
    const tones = {
        amber: "bg-amber-50 text-amber-700",
        blue: "bg-blue-50 text-blue-700",
        rose: "bg-rose-50 text-rose-700",
        emerald: "bg-emerald-50 text-emerald-700",
    };
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-cDarkView">
            <div className="flex items-center gap-3">
                <span
                    className={`flex size-9 items-center justify-center rounded-lg ${tones[tone]}`}
                >
                    <Building2 size={17} />
                </span>
                <div>
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="text-xl font-semibold">{value}</p>
                </div>
            </div>
        </div>
    );
}

function Status({ value }) {
    const tones = {
        approved: "bg-emerald-50 text-emerald-700",
        pending: "bg-amber-50 text-amber-700",
        in_review: "bg-blue-50 text-blue-700",
        information_required: "bg-orange-50 text-orange-700",
        rejected: "bg-rose-50 text-rose-700",
        withdrawn: "bg-slate-100 text-slate-600",
    };
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[value] || tones.withdrawn}`}
        >
            {String(value || "")
                .replaceAll("_", " ")
                .replace(/^./, (letter) => letter.toUpperCase())}
        </span>
    );
}

function formatDate(value) {
    return value ? adminFormatDate(value) : "—";
}
