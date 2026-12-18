import { Ban, BriefcaseBusiness, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Checkbox } from "@backend/components/ui/checkbox";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { proposalService } from "@backend/services/proposalService";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

const statusClass = {
    draft: "bg-slate-100 text-slate-700",
    sent: "bg-sky-100 text-sky-700",
    viewed: "bg-cyan-100 text-cyan-700",
    accepted: "bg-emerald-100 text-emerald-700",
    rejected: "bg-rose-100 text-rose-700",
    expired: "bg-amber-100 text-amber-800",
    converted: "bg-violet-100 text-violet-700",
    cancelled: "bg-slate-200 text-slate-700",
    superseded: "bg-slate-200 text-slate-600",
};
const defaultFilters = { search: "", status: "", assigned_to: "", date_from: "", date_to: "" };
const recipientTypeLabels = {
    existing: "Existing customer",
    lead: "CRM lead",
    walk_in: "Walk-in customer",
};
const statusOptions = [
    "draft",
    "sent",
    "viewed",
    "accepted",
    "rejected",
    "converted",
    "expired",
    "cancelled",
    "superseded",
].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
}));

export default function Proposals() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const can = useCan();
    const [rows, setRows] = useState([]);
    const [stats, setStats] = useState({});
    const [meta, setMeta] = useState({});
    const [filters, setFilters] = useState(() => filtersFromSearchParams(searchParams));
    const [appliedFilters, setAppliedFilters] = useState(() => filtersFromSearchParams(searchParams));
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);
    const [loading, setLoading] = useState(true);
    const selection = useBulkSelection(rows);
    const selectedRows = useMemo(
        () => rows.filter((row) => selection.selectedIds.includes(row.id)),
        [rows, selection.selectedIds]
    );

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await proposalService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.message);
            await load();
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Unable to update selected proposals."
            );
            throw error;
        }
    };

    const bulkActions = [
        {
            key: "cancel",
            label: "Cancel",
            icon: Ban,
            permission: "proposals-edit",
            fields: [
                {
                    name: "reason",
                    label: "Cancellation reason",
                    type: "textarea",
                    required: true,
                    rows: 3,
                    placeholder: "Explain why these proposals are being cancelled",
                },
            ],
            disabled: ({ selectedRows: selected }) =>
                !selected.some(
                    (row) =>
                        ["sent", "viewed", "accepted", "rejected", "expired"].includes(
                            row.status
                        ) && !row.converted_quotation_id
                ),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter(
                    (row) =>
                        ["sent", "viewed", "accepted", "rejected", "expired"].includes(
                            row.status
                        ) && !row.converted_quotation_id
                ).length;
                const skipped = selected.length - eligible;
                return `Cancel ${eligible} eligible proposal${eligible === 1 ? "" : "s"}.${skipped ? ` ${skipped} ineligible selection${skipped === 1 ? "" : "s"} will be skipped.` : ""}`;
            },
            handler: runBulkAction,
        },
        {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            permission: "proposals-delete",
            disabled: ({ selectedRows: selected }) =>
                !selected.some((row) => ["draft", "cancelled"].includes(row.status)),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter((row) =>
                    ["draft", "cancelled"].includes(row.status)
                ).length;
                const skipped = selected.length - eligible;
                return `Permanently delete ${eligible} eligible proposal${eligible === 1 ? "" : "s"}?${skipped ? ` ${skipped} ineligible selection${skipped === 1 ? "" : "s"} will be skipped.` : ""}`;
            },
            confirmLabel: "Delete proposals",
            handler: runBulkAction,
        },
    ];

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await proposalService.list({
                search: appliedFilters.search || undefined,
                status: appliedFilters.status || undefined,
                assigned_to: appliedFilters.assigned_to || undefined,
                date_from: appliedFilters.date_from || undefined,
                date_to: appliedFilters.date_to || undefined,
                page,
                per_page: perPage,
            });
            setRows(response.data || []);
            setStats(response.stats || {});
            setMeta(response.meta || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load proposals.");
        } finally {
            setLoading(false);
        }
    }, [appliedFilters, page, perPage]);

    useEffect(() => {
        const timer = window.setTimeout(load, 250);
        return () => window.clearTimeout(timer);
    }, [load]);

    const applyFilters = (nextFilters) => {
        selection.clearSelection();
        setPage(1);
        setAppliedFilters(nextFilters);
    };

    const resetFilters = () => {
        selection.clearSelection();
        setFilters({ ...defaultFilters });
        setPage(1);
        setAppliedFilters({ ...defaultFilters });
        setSearchParams({}, { replace: true });
    };

    return (
        <div className="min-h-screen">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Proposals</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Create, share, and manage customer proposals in one place.
                    </p>
                </div>
                <div className="flex gap-2">
                    {can("proposals-create") ? (
                        <button
                            type="button"
                            onClick={() => navigate(ROUTES.proposal.create)}
                            title="Create proposal"
                            className="inline-flex h-10 items-center gap-2 rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white hover:bg-cPrimary600"
                        >
                            <Plus size={16} /> New Proposal
                        </button>
                    ) : null}
                </div>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                    ["Current Proposals", stats.total],
                    ["Drafts to Finish", stats.draft],
                    ["Awaiting Customer", stats.sent],
                    ["Won / Converted", Number(stats.accepted || 0) + Number(stats.converted || 0)],
                ].map(([label, value]) => (
                    <div
                        key={label}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                    >
                        <p className="text-xs font-medium text-slate-500">{label}</p>
                        <p className="mt-1 text-2xl font-bold text-slate-900">{value || 0}</p>
                    </div>
                ))}
            </div>

            <div className="relative z-20">
                <DataTableFilters
                    variant="dropdown"
                    title="Proposal List"
                    fields={[
                        {
                            name: "search",
                            type: "search",
                            placeholder: "Search proposal, title, recipient or phone",
                            showInToolbar: true,
                        },
                        {
                            name: "status",
                            type: "select",
                            label: "Status",
                            placeholder: "Current proposals",
                            options: statusOptions,
                        },
                        {
                            name: "assigned_to",
                            type: "staff-select",
                            label: "Assigned Staff",
                            status: "",
                            placeholder: "All assigned staff",
                        },
                        {
                            name: "created_period",
                            type: "date-range",
                            label: "Created Date",
                            startName: "date_from",
                            endName: "date_to",
                            placeholder: "Select created date range",
                        },
                    ]}
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    onSearch={applyFilters}
                    onReset={resetFilters}
                    debounceMs={400}
                />
                <BulkActions
                    actions={bulkActions}
                    selectedIds={selection.selectedIds}
                    selectionContext={{ selectedRows }}
                    onClear={selection.clearSelection}
                    onCompleted={() => selection.clearSelection()}
                    can={can}
                    entityName="proposal"
                    entityNamePlural="proposals"
                    floating
                />
            </div>
            <div className="data-table-shell overflow-hidden rounded-b-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                                <th className="w-12 px-4 py-3">
                                    <Checkbox
                                        checked={
                                            selection.isPageSelected
                                                ? true
                                                : selection.isPagePartiallySelected
                                                  ? "indeterminate"
                                                  : false
                                        }
                                        onCheckedChange={(checked) =>
                                            selection.togglePage(checked === true)
                                        }
                                        aria-label="Select all proposals on this page"
                                    />
                                </th>
                                <th className="px-4 py-3">Proposal</th>
                                <th className="px-4 py-3">Recipient</th>
                                <th className="px-4 py-3">Assigned To</th>
                                <th className="px-4 py-3">Date / Validity</th>
                                <th className="px-4 py-3 text-right">Proposed Value</th>
                                <th className="px-4 py-3">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((row) => (
                                <tr
                                    key={row.id}
                                    onClick={() => navigate(ROUTES.proposal.details(row.id))}
                                    className="cursor-pointer hover:bg-slate-50"
                                >
                                    <td
                                        className="w-12 px-4 py-3"
                                        onClick={(event) => event.stopPropagation()}
                                    >
                                        <Checkbox
                                            checked={selection.isSelected(row.id)}
                                            onCheckedChange={(checked) =>
                                                selection.toggleOne(row.id, checked === true)
                                            }
                                            aria-label={`Select proposal ${row.proposal_no}`}
                                        />
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className="font-semibold text-cPrimary600">
                                            {row.proposal_no}
                                        </span>
                                        {row.revision_no > 0 ? (
                                            <span className="ml-2 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                                                Revision {row.revision_no}
                                            </span>
                                        ) : null}
                                        <span
                                            className="block max-w-80 truncate text-xs text-slate-500"
                                            title={row.title}
                                        >
                                            {row.title}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        {row.customer_type === "existing" &&
                                        row.customer_id &&
                                        can("customers") ? (
                                            <Link
                                                to={ROUTES.customers.profile(row.customer_id)}
                                                className="font-medium text-cPrimary600 hover:underline"
                                                title={`View ${row.billing_name}`}
                                                onClick={(event) => event.stopPropagation()}
                                            >
                                                {row.billing_name}
                                            </Link>
                                        ) : (
                                            <span className="font-medium text-slate-800">
                                                {row.billing_name}
                                            </span>
                                        )}
                                        <span className="block text-xs text-slate-500">
                                            {recipientTypeLabels[row.customer_type] || "Recipient"}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        {row.assigned_staff_name ? (
                                            <span className="font-medium text-slate-700">
                                                {row.assigned_staff_name}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400">Unassigned</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">
                                        {formatDate(row.proposal_date)}
                                        <span className="block text-xs text-slate-400">
                                            Valid until {formatDate(row.expiry_date)}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-right font-semibold">
                                        {formatCurrency(row.total, row.currency)}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span
                                            className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusClass[row.status] || statusClass.draft}`}
                                        >
                                            {row.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                            {!loading && !rows.length ? (
                                <tr>
                                    <td
                                        colSpan="7"
                                        className="px-4 py-14 text-center text-slate-500"
                                    >
                                        <BriefcaseBusiness className="mx-auto mb-2" />
                                        No proposals found. Create one when you need to explain the
                                        solution before giving a formal quotation.
                                    </td>
                                </tr>
                            ) : null}
                            {loading ? (
                                <tr>
                                    <td
                                        colSpan="7"
                                        className="px-4 py-10 text-center text-slate-500"
                                    >
                                        Loading proposals...
                                    </td>
                                </tr>
                            ) : null}
                        </tbody>
                    </table>
                </div>
                <DataTablePagination
                    meta={meta}
                    page={page}
                    setPage={(value) => {
                        selection.clearSelection();
                        setPage(value);
                    }}
                    loading={loading}
                    perPage={perPage}
                    onPerPageChange={(value) => {
                        selection.clearSelection();
                        setPerPage(Number(value));
                        setPage(1);
                    }}
                />
            </div>
        </div>
    );
}

function filtersFromSearchParams(searchParams) {
    return {
        ...defaultFilters,
        assigned_to: searchParams.get("assigned_to") || "",
        date_from: searchParams.get("date_from") || "",
        date_to: searchParams.get("date_to") || "",
    };
}
