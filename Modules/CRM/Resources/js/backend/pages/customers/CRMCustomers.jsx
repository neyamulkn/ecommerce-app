import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { CUSTOMER_TYPE_OPTIONS } from "../../utils/crmFormHelpers";
import { display, label, toOptions } from "../../utils/crmFormatters";

const ENTITY = "customers";

const BOOL_OPTIONS = [
    { value: "true", label: "Yes" },
    { value: "false", label: "No" },
];

const customerColumns = [
    "name",
    "customer_type",
    "priority",
    "source",
    "email",
    "phone",
    "status",
];

export default function CRMCustomers() {
    const navigate = useNavigate();
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [lookupMeta, setLookupMeta] = useState({});
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters());
    const [loading, setLoading] = useState(true);

    const options = useMemo(() => buildOptions(lookupMeta), [lookupMeta]);
    const filterFields = useMemo(() => buildFilterFields(options), [options]);

    const load = (currentPage = page, currentFilters = filters) => {
        setLoading(true);

        Promise.all([
            crmService.list(ENTITY, { ...currentFilters, page: currentPage }),
            crmService.meta(crmMetaScopes.customers),
        ])
            .then(([records, metaResponse]) => {
                const payload = records.data?.data;

                setRows(payload?.items || []);
                setMeta(payload?.meta || {});
                setLookupMeta(metaResponse.data?.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load customers"))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load(1, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (page === 1) return;

        load(page);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    const submitSearch = (nextFilters = filters) => {
        if (page === 1) {
            load(1, nextFilters);
            return;
        }

        setPage(1);
    };

    const changePerPage = (nextPerPage) => {
        const nextFilters = { ...filters, per_page: Number(nextPerPage) };

        setFilters(nextFilters);

        if (page === 1) {
            load(1, nextFilters);
            return;
        }

        setPage(1);
    };

    const rowStart = ((meta?.current_page || page) - 1) * Number(filters.per_page) + 1;
    const columns = [
        { label: "#", width: "60px" },
        ...customerColumns.map((column) => ({ label: label(column), minWidth: column === "name" ? "220px" : undefined })),
        { label: "Actions", width: "130px", className: "text-right" },
    ];

    return (
        <>
            <div className="space-y-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold text-foreground">Lead Customers</h1>
                        <p className="mt-1 text-sm text-muted-foreground">Customers created from converted CRM leads. Add and edit customers from the main customer module.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" title="Back to lead list" onClick={() => navigate("/admin/crm/leads")}>
                            <ArrowLeft />
                            Lead List
                        </Button>
                    </div>
                </div>

                <DataTableFilters
                    title="CRM Customer List"
                    variant="dropdown"
                    fields={filterFields}
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    onSearch={submitSearch}
                    debounceMs={500}
                />

                <DataTable
                    columns={columns}
                    data={rows}
                    loading={loading}
                    tableClassName="min-w-full table-fixed"
                    renderRow={(row, index) => (
                        <DataTableRow key={row.id}>
                            <DataTableCell className="text-slate-400">{rowStart + index}</DataTableCell>
                            {customerColumns.map((column) => (
                                <DataTableCell key={column} truncate title={cellTitle(row, column, options)}>
                                    {renderCell(row, column, lookupMeta)}
                                </DataTableCell>
                            ))}
                            <DataTableCell>
                                <div className="flex justify-end gap-1">
                                    <Button type="button" size="sm" variant="outline" title="View customer profile" onClick={() => navigate(globalCustomerProfilePath(row.id))}>
                                        <Eye size={14} />
                                        Profile
                                    </Button>
                                </div>
                            </DataTableCell>
                        </DataTableRow>
                    )}
                    notFoundMessage="No lead-converted customers found."
                />

                <DataTablePagination
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={filters.per_page}
                    onPerPageChange={changePerPage}
                    className="-mt-4 rounded-b border border-t-0 bg-white"
                />
            </div>

        </>
    );
}

function renderCell(row, column, meta) {
    if (column === "priority") {
        return <PriorityBadge value={row.priority} />;
    }

    if (column === "status") {
        return <StatusBadge meta={meta} value={row.status} />;
    }

    if (column === "source") {
        return <SourceCell row={row} />;
    }

    if (column === "name") {
        return (
            <span className="block max-w-full truncate font-medium text-slate-900">
                {display(row.name || row.company_name || row.email || row.phone)}
            </span>
        );
    }

    return display(row[column]);
}

function SourceCell({ row }) {
    return (
        <div className="flex min-w-0 items-center gap-2">
            <span className="truncate capitalize">{display(row.source)}</span>
        </div>
    );
}

function cellTitle(row, column, options) {
    if (column === "assigned_to") {
        return assignedStaffLabel(row, options);
    }

    return display(row[column]);
}

function StatusBadge({ meta, value }) {
    const status = customerStatusMeta(meta, value);

    return (
        <Badge variant="outline" className={status.className} style={badgeStyle(status.color)}>
            {status.label}
        </Badge>
    );
}

function PriorityBadge({ value }) {
    const className = {
        urgent: "border-red-200 bg-red-50 text-red-700",
        high: "border-orange-200 bg-orange-50 text-orange-700",
        medium: "border-amber-200 bg-amber-50 text-amber-700",
        low: "border-slate-200 bg-slate-50 text-slate-600",
    }[value] || "border-slate-200 bg-slate-50 text-slate-700";

    return <Badge variant="outline" className={`capitalize ${className}`}>{display(value)}</Badge>;
}

function defaultFilters() {
    return {
        search: "",
        customer_type: "",
        customer_group: "",
        priority: "",
        status: "",
        portal_enabled: "",
        per_page: 15,
    };
}

function buildFilterFields(options) {
    return [
        {
            name: "search",
            type: "text",
            placeholder: "Search customers...",
            showInToolbar: true,
        },
        { name: "customer_type", type: "select", placeholder: "All Customer Types", options: toOptions(options.customer_type || []) },
        { name: "customer_group", type: "select", placeholder: "All Customer Groups", options: toOptions(options.customer_group || []) },
        { name: "priority", type: "select", placeholder: "All Priorities", options: toOptions(options.priority || []) },
        { name: "status", type: "select", placeholder: "All Status", options: toOptions(options.customer_status || []) },
        { name: "portal_enabled", type: "select", placeholder: "Portal Access", options: BOOL_OPTIONS },
    ];
}

function buildOptions(meta) {
    const staticOptions = meta.static || {};

    return {
        customer_type: CUSTOMER_TYPE_OPTIONS,
        customer_status: staticOptions.customer_statuses,
        customer_group: staticOptions.customer_groups,
        priority: staticOptions.priorities,
        assigned_to: (meta.staff || []).map((staff) => ({ value: staff.id, label: `${staff.name}${staff.email ? ` (${staff.email})` : ""}` })),
    };
}

function assignedStaffLabel(row, options = {}) {
    const assignedName = row.assigned_staff?.name || row.assignedStaff?.name;

    if (assignedName) {
        return assignedName;
    }

    const assignedOption = (options.assigned_to || []).find((option) => String(option.value) === String(row.assigned_to));

    return assignedOption?.label || display(row.assigned_to);
}

function isConvertedFromLead(row) {
    const metadata = row.metadata || {};

    return Boolean(
        metadata.created_from === "crm_lead"
        || metadata.converted_from_lead_id
        || metadata.last_converted_lead_id
        || (Array.isArray(metadata.converted_lead_ids) && metadata.converted_lead_ids.length > 0)
    );
}

function globalCustomerProfilePath(id) {
    return `/admin/customers/${id}/profile`;
}

function customerStatusMeta(meta = {}, value) {
    const key = String(value || "");
    const option = (meta.setting_options?.customer_statuses || []).find((status) => String(status.key) === key);

    return {
        label: option?.name || display(value),
        color: option?.color,
        className: statusBadgeClassName(key),
    };
}

function statusBadgeClassName(value) {
    if (["completed", "closed", "accepted", "converted", "active"].includes(value)) {
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
    }

    if (["in_progress", "contacted", "sent", "waiting", "pending", "open", "draft"].includes(value)) {
        return "border-sky-200 bg-sky-50 text-sky-700";
    }

    if (["missed", "expired"].includes(value)) {
        return "border-amber-200 bg-amber-50 text-amber-700";
    }

    if (["cancelled", "rejected", "blocked", "lost", "inactive"].includes(value)) {
        return "border-red-200 bg-red-50 text-red-700";
    }

    return "border-slate-200 bg-slate-50 text-slate-700";
}

function badgeStyle(color) {
    if (!isHexColor(color)) {
        return undefined;
    }

    return {
        borderColor: hexToRgba(color, 0.35),
        backgroundColor: hexToRgba(color, 0.1),
        color,
    };
}

function hexToRgba(hex, alpha) {
    const normalized = hex.replace("#", "");
    const full = normalized.length === 3
        ? normalized.split("").map((part) => `${part}${part}`).join("")
        : normalized;
    const value = Number.parseInt(full, 16);
    const red = (value >> 16) & 255;
    const green = (value >> 8) & 255;
    const blue = value & 255;

    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function isHexColor(value) {
    return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value || ""));
}
