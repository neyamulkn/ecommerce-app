import { Ban, FileCheck2, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Checkbox } from "@backend/components/ui/checkbox";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { quotationService } from "@backend/services/quotationService";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

const statusClass = { draft: "bg-slate-100 text-slate-700", sent: "bg-sky-100 text-sky-700", viewed: "bg-cyan-100 text-cyan-700", accepted: "bg-emerald-100 text-emerald-700", rejected: "bg-rose-100 text-rose-700", converted: "bg-violet-100 text-violet-700", expired: "bg-amber-100 text-amber-700", cancelled: "bg-slate-200 text-slate-700", superseded: "bg-slate-200 text-slate-600" };
const defaultFilters = { search: "", status: "", assigned_to: "", date_from: "", date_to: "" };
const recipientTypeLabels = {
    existing: "Existing customer",
    lead: "CRM lead",
    walk_in: "Walk-in customer",
};
const statusOptions = ["draft", "sent", "viewed", "accepted", "rejected", "converted", "expired", "cancelled", "superseded"].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
}));

export default function Quotations() {
    const can = useCan();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [rows, setRows] = useState([]);
    const [stats, setStats] = useState({});
    const [filters, setFilters] = useState(() => filtersFromSearchParams(searchParams));
    const [appliedFilters, setAppliedFilters] = useState(() => filtersFromSearchParams(searchParams));
    const [loading, setLoading] = useState(true);
    const [meta, setMeta] = useState({});
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);
    const selection = useBulkSelection(rows);
    const selectedRows = useMemo(
        () => rows.filter((row) => selection.selectedIds.includes(row.id)),
        [rows, selection.selectedIds]
    );

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await quotationService.list({ search: appliedFilters.search || undefined, status: appliedFilters.status || undefined, assigned_to: appliedFilters.assigned_to || undefined, date_from: appliedFilters.date_from || undefined, date_to: appliedFilters.date_to || undefined, page, per_page: perPage });
            setRows(response.data || []); setStats(response.stats || {}); setMeta(response.meta || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load quotations.");
        } finally { setLoading(false); }
    }, [appliedFilters, page, perPage]);

    useEffect(() => { load(); }, [load]);

    const resetFilters = () => {
        selection.clearSelection();
        setFilters({ ...defaultFilters });
        setAppliedFilters({ ...defaultFilters });
        setPage(1);
        setSearchParams({}, { replace: true });
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await quotationService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.message);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update selected quotations.");
            throw error;
        }
    };

    const bulkActions = [
        {
            key: "cancel", label: "Cancel", icon: Ban,
            permission: "quotations-edit",
            fields: [{ name: "reason", label: "Cancellation reason", type: "textarea", required: true, rows: 3, placeholder: "Explain why these quotations are being cancelled" }],
            disabled: ({ selectedRows: selected }) => !selected.some((row) => ["sent", "viewed", "accepted", "rejected", "expired"].includes(row.status) && !row.converted_invoice_id),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter((row) => ["sent", "viewed", "accepted", "rejected", "expired"].includes(row.status) && !row.converted_invoice_id).length;
                const skipped = selected.length - eligible;
                return `Cancel ${eligible} eligible quotation${eligible === 1 ? "" : "s"}.${skipped ? ` ${skipped} ineligible selection${skipped === 1 ? "" : "s"} will be skipped.` : ""}`;
            },
            handler: runBulkAction,
        },
        {
            key: "delete", label: "Delete", icon: Trash2, variant: "danger",
            permission: "quotations-delete",
            disabled: ({ selectedRows: selected }) => !selected.some((row) => ["draft", "cancelled"].includes(row.status)),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter((row) => ["draft", "cancelled"].includes(row.status)).length;
                const skipped = selected.length - eligible;
                return `Permanently delete ${eligible} eligible quotation${eligible === 1 ? "" : "s"}?${skipped ? ` ${skipped} ineligible selection${skipped === 1 ? "" : "s"} will be skipped.` : ""}`;
            },
            confirmLabel: "Delete quotations", handler: runBulkAction,
        },
    ];

    return (
        <div className="min-h-screen">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                <div><h1 className="text-2xl font-bold text-slate-900">Quotations</h1><p className="mt-1 text-sm text-slate-500">Create, review, and manage customer quotations in one place.</p></div>
                <div className="flex gap-2">
                    {can("quotations-create") ? <button type="button" onClick={() => navigate(ROUTES.quotation.create)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white hover:bg-cPrimary600"><Plus size={16} /> New Quotation</button> : null}
                </div>
            </div>
            <div className="mb-5 grid gap-3 grid-cols-2 md:grid-cols-4">
                {[['All Quotations', stats.total], ['Waiting to Send', stats.draft], ['Awaiting Decision', stats.sent], ['Ready / Converted', Number(stats.accepted || 0) + Number(stats.converted || 0)]].map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4 shadow-sm"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value || 0}</p></div>)}
            </div>
            <div className="relative z-20">
            <DataTableFilters
                variant="dropdown"
                title="Quotation List"
                fields={[
                    { name: "search", type: "search", placeholder: "Search number, subject, customer or phone", showInToolbar: true },
                    { name: "status", type: "select", label: "Status", placeholder: "Current quotations", options: statusOptions },
                    { name: "assigned_to", type: "staff-select", label: "Assigned Staff", status: "", placeholder: "All assigned staff" },
                    { name: "created_period", type: "date-range", label: "Created Date", startName: "date_from", endName: "date_to", placeholder: "Select created date range" },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={(next) => { selection.clearSelection(); setPage(1); setAppliedFilters(next); }}
                onReset={resetFilters}
                debounceMs={400}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="quotation" entityNamePlural="quotations" floating />
            </div>
            <div className="data-table-shell overflow-hidden rounded-b-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="w-12 px-4 py-3"><Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all quotations on this page" /></th><th className="px-4 py-3">Quotation</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Assigned To</th><th className="px-4 py-3">Date / Valid Until</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y">
                    {rows.map((row) => <tr key={row.id} onClick={() => navigate(ROUTES.quotation.details(row.id))} className="cursor-pointer hover:bg-slate-50"><td className="w-12 px-4 py-3" onClick={(event) => event.stopPropagation()}><Checkbox checked={selection.isSelected(row.id)} onCheckedChange={(checked) => selection.toggleOne(row.id, checked === true)} aria-label={`Select quotation ${row.quotation_no}`} /></td><td className="px-4 py-3"><span className="font-semibold text-cPrimary600">{row.quotation_no}</span>{Number(row.revision_no) > 0 ? <span className="ml-2 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">Revision {row.revision_no}</span> : null}{row.subject ? <span className="block max-w-64 truncate text-xs font-normal text-slate-500" title={row.subject}>{row.subject}</span> : null}</td><td className="px-4 py-3">
    {row.customer_type === "existing" && row.customer_id && can("customers") ? (
        <Link
            to={ROUTES.customers.profile(row.customer_id)}
            className="font-medium text-cPrimary600 hover:underline"
            title={`View ${row.billing_name}`}
            onClick={(event) => event.stopPropagation()}
        >
            {row.billing_name}
        </Link>
    ) : (
        <span className="font-medium text-slate-800">{row.billing_name}</span>
    )}
    <span className="block text-xs text-slate-500">
        {recipientTypeLabels[row.customer_type] || "Recipient"}
    </span>

</td><td className="px-4 py-3">{row.assigned_staff_name ? <span className="font-medium text-slate-700">{row.assigned_staff_name}</span> : <span className="text-slate-400">Unassigned</span>}</td><td className="px-4 py-3 text-slate-600">{formatDate(row.issue_date)}<span className="block text-xs text-slate-400">{row.expiry_date ? `Valid until ${formatDate(row.expiry_date)}` : 'No expiry set'}</span>{row.service_date ? <span className="block text-xs text-slate-400">Service {formatDate(row.service_date)}</span> : null}</td><td className="px-4 py-3 text-right font-semibold">{formatCurrency(row.total, row.currency)}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusClass[row.status] || statusClass.draft}`}>{row.status}</span></td></tr>)}
                    {!loading && !rows.length ? <tr><td colSpan="7" className="px-4 py-12 text-center text-slate-500"><FileCheck2 className="mx-auto mb-2" />No quotations found.</td></tr> : null}
                    {loading ? <tr><td colSpan="7" className="px-4 py-10 text-center text-slate-500">Loading quotations...</td></tr> : null}
                </tbody></table></div>
                <DataTablePagination meta={meta} page={page} setPage={(value) => { selection.clearSelection(); setPage(value); }} loading={loading} perPage={perPage} onPerPageChange={(value) => { selection.clearSelection(); setPerPage(Number(value)); setPage(1); }} />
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
