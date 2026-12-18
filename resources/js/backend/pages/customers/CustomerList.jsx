import { BookOpen, Edit, RefreshCw, Trash2, UserMinus, Users, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import Avatar from "@backend/components/common/Avatar";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import ImportExportActions from "@backend/components/import-export/ImportExportActions";
import PageTitle from "@backend/components/PageTitle";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton, TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import { Checkbox } from "@backend/components/ui/checkbox";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { customerService } from "@backend/services/customerService";
import { toastNotify } from "@backend/utils/toast";

import CustomerFormDrawer from "./CustomerFormDrawer";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";

const CUSTOMER_IMPORT_EXPORT_ADAPTER = {
    key: "customers",
    singularLabel: "Customer",
    pluralLabel: "Customers",
    existingRecordMatchHelp:
        "Customers with a matching code, email, or phone are considered existing or duplicate.",
    meta: customerService.importExportMeta,
    downloadTemplate: customerService.downloadImportTemplate,
    previewImport: customerService.previewImport,
    importFile: customerService.importFile,
    confirmImport: customerService.confirmImport,
    processImportBatch: customerService.processImportBatch,
    continueImportInBrowser: customerService.continueImportInBrowser,
    continueExportSynchronously: customerService.continueExportSynchronously,
    countExportRecords: customerService.countExportRecords.bind(customerService),
    exportFile: customerService.exportFile,
    operationStatus: customerService.importExportOperation,
    activeImportOperation: customerService.activeImportOperation,
    downloadOperation: customerService.downloadImportExportOperation,
    downloadImportReport: customerService.downloadImportReport,
};

// ─── badge helpers ────────────────────────────────────────────────────────────
const STATUS_CLS = {
    active: "bg-emerald-100 text-emerald-700",
    pending: "bg-amber-100 text-amber-700",
    inactive: "bg-gray-100 text-gray-500",
    blocked: "bg-red-100 text-red-700",
};
const CUSTOMER_STATUS_OPTIONS = [
    { value: "active", label: "Active" },
    { value: "pending", label: "Pending approval" },
    { value: "inactive", label: "Inactive" },
    { value: "blocked", label: "Blocked" },
];

// ─── stat card ────────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, sub, color = "slate", active = false, onClick }) {
    const colors = {
        slate: "bg-slate-50 text-slate-600 ring-slate-200",
        emerald: "bg-emerald-50 text-emerald-600 ring-emerald-200",
        blue: "bg-blue-50 text-blue-600 ring-blue-200",
        amber: "bg-amber-50 text-amber-600 ring-amber-200",
        red: "bg-red-50 text-red-600 ring-red-200",
    };
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`flex w-full items-center gap-4 rounded-xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${active ? "border-blue-400 ring-2 ring-blue-100" : "border-slate-200"}`}
        >
            <span
                className={`flex size-11 shrink-0 items-center justify-center rounded-xl ring-1 ${colors[color]}`}
            >
                <Icon className="size-5" />
            </span>
            <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums">
                    {value ?? "—"}
                </p>
                {sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}
            </div>
        </button>
    );
}

// ─── main component ───────────────────────────────────────────────────────────
export default function CustomerList() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [customers, setCustomers] = useState([]);
    const [pageStats, setPageStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [statsLoading, setStatsLoading] = useState(true);
    const [filters, setFilters] = useState(() =>
        defaultFilters({
            assigned_to: searchParams.get("assigned_to") || "",
            date_from: searchParams.get("date_from") || "",
            date_to: searchParams.get("date_to") || "",
        })
    );
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0, from: 0, to: 0 });
    const confirmModal = useConfirmAlertModalHook();
    const can = useCan();
    const {
        selectedIds,
        isSelected,
        isPageSelected,
        isPagePartiallySelected,
        toggleOne,
        togglePage,
        clearSelection,
    } = useBulkSelection(customers);
    const filterFields = useMemo(() => buildFilterFields(), []);
    const activeFilterCount = [
        filters.search,
        filters.status,
        filters.order_activity,
        filters.quick_view,
        filters.assigned_to,
        filters.date_from || filters.date_to,
    ].filter(Boolean).length;

    const fetchStats = () => {
        setStatsLoading(true);
        customerService
            .stats()
            .then(setPageStats)
            .catch(() => toastNotify.error("Failed to load customer summary"))
            .finally(() => setStatsLoading(false));
    };

    // top-card stats (separate request)
    useEffect(() => {
        fetchStats();
    }, []);

    const fetchCustomers = async (nextPage = page, nextFilters = filters) => {
        setLoading(true);
        try {
            const data = await customerService.list({
                page: nextPage,
                per_page: nextFilters.per_page || undefined,
                search: nextFilters.search || undefined,
                status: nextFilters.status || undefined,
                assigned_to: nextFilters.assigned_to || undefined,
                order_activity: nextFilters.order_activity || undefined,
                quick_view: nextFilters.quick_view || undefined,
                date_from: nextFilters.date_from || undefined,
                date_to: nextFilters.date_to || undefined,
            });
            setCustomers(data?.data || []);
            setMeta({
                current_page: data?.current_page || 1,
                last_page: data?.last_page || 1,
                total: data?.total || 0,
                from: data?.from || 0,
                to: data?.to || 0,
            });
            setPage(data?.current_page || 1);
        } catch {
            toastNotify.error("Failed to load customers");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCustomers(page, filters);
    }, [page]); // eslint-disable-line

    useEffect(() => {
        clearSelection();
    }, [page, filters, clearSelection]);

    useEffect(() => {
        if (!loading && page > meta.last_page && meta.last_page > 0) setPage(meta.last_page);
    }, [loading, meta.last_page, page]);

    const submitSearch = (nf = filters) => {
        if (page === 1) {
            fetchCustomers(1, nf);
            return;
        }
        setPage(1);
    };
    const resetFilters = () => {
        const nf = defaultFilters();
        setSearchParams({}, { replace: true });
        setFilters(nf);
        if (page === 1) {
            fetchCustomers(1, nf);
            return;
        }
        setPage(1);
    };
    const applyQuickView = (quickView) => {
        const nextFilters = {
            ...defaultFilters(),
            per_page: filters.per_page,
            quick_view: quickView,
        };
        setFilters(nextFilters);
        if (page === 1) {
            fetchCustomers(1, nextFilters);
            return;
        }
        setPage(1);
    };
    const clearQuickView = () => {
        setFilters((current) => (current.quick_view ? { ...current, quick_view: "" } : current));
    };
    const changePerPage = (v) => {
        const nf = { ...filters, per_page: Number(v) || 15 };
        setFilters(nf);
        if (page === 1) {
            fetchCustomers(1, nf);
            return;
        }
        setPage(1);
    };
    const getDeleteTargetPage = () =>
        customers.length === 1 && meta.current_page > 1 ? meta.current_page - 1 : meta.current_page;

    // ── Customer form drawer ──────────────────────────────────────────────────
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState(null);

    const openCustomerForm = (customer = null) => {
        setEditingCustomer(customer);
        setDrawerOpen(true);
    };

    const handleFormSuccess = () => {
        fetchStats();
        if (editingCustomer) {
            fetchCustomers(page, filters);
        } else {
            page === 1 ? fetchCustomers(1, filters) : setPage(1);
        }
    };

    const handleImportComplete = async () => {
        clearSelection();
        await fetchCustomers(page, filters);
        fetchStats();
    };

    const deleteCustomer = async (customer) => {
        const ok = await confirmModal.configAlertModal({
            title: "Delete Customer",
            message: `Delete "${customer.name}"?`,
            type: "danger",
            confirmText: "Yes, Delete",
            cancelText: "Cancel",
        });
        if (!ok) return;
        try {
            await customerService.remove(customer.id);
            const tp = getDeleteTargetPage();
            tp !== page ? setPage(tp) : await fetchCustomers(tp, filters);
            fetchStats();
            toastNotify.success("Customer deleted");
        } catch (e) {
            toastNotify.error(e.response?.data?.message || "Delete failed");
        }
        confirmModal.handleAlertClose();
    };

    const executeBulkAction = async ({ selectedIds, values, action }) => {
        try {
            const response = await customerService.bulkAction(action.key, selectedIds, values);
            const targetPage =
                action.key === "delete" && selectedIds.length >= customers.length && page > 1
                    ? page - 1
                    : page;

            if (targetPage !== page) setPage(targetPage);
            else await fetchCustomers(targetPage, filters);
            fetchStats();
            toastNotify.success(response.message || "Bulk action completed successfully");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk action failed");
            throw error;
        }
    };

    const bulkActions = [
        {
            key: "change_status",
            label: "Change status",
            dialogTitle: "Change customer status",
            icon: RefreshCw,
            permission: "customers-edit",
            confirm: (count) =>
                `Choose the new status for ${count} selected ${count === 1 ? "customer" : "customers"}.`,
            confirmLabel: "Update status",
            fields: [
                {
                    name: "status",
                    type: "select",
                    label: "New status",
                    placeholder: "Select status",
                    required: true,
                    options: CUSTOMER_STATUS_OPTIONS,
                },
            ],
            handler: executeBulkAction,
        },
        {
            key: "delete",
            label: "Delete",
            dialogTitle: "Delete selected customers",
            icon: Trash2,
            variant: "danger",
            permission: "customers-delete",
            confirm: (count) =>
                `Remove ${count} selected ${count === 1 ? "customer" : "customers"} from active records? This action requires an administrator to restore them.`,
            confirmLabel: "Delete selected",
            handler: executeBulkAction,
        },
    ];

    return (
        <>
            <PageTitle>Customers</PageTitle>
            <div className="mb-5 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Customers</h1>
                    <p className="mt-0.5 text-sm text-slate-500">
                        Manage all customer records
                    </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {can("customers-import") || can("customers-export") ? (
                        <ImportExportActions
                            adapter={CUSTOMER_IMPORT_EXPORT_ADAPTER}
                            onImported={handleImportComplete}
                            canImport={can("customers-import")}
                            canExport={can("customers-export")}
                            exportContext={{
                                filters,
                                filterFields,
                                activeFilterCount,
                                filteredCount: meta.total,
                                totalCount: pageStats?.total,
                                selectedIds,
                            }}
                        />
                    ) : null}
                    {can("customers-create") ? (
                        <AddButton onClick={() => openCustomerForm()}>Add Customer</AddButton>
                    ) : null}
                </div>
            </div>

            {/* Top stat cards */}
            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                    icon={Users}
                    label="Total Customers"
                    value={statsLoading ? "…" : pageStats?.total}
                    color="slate"
                    onClick={() => applyQuickView("")}
                />
                <StatCard
                    icon={UserPlus}
                    label="New This Month"
                    value={statsLoading ? "…" : pageStats?.new_this_month}
                    color="blue"
                    active={filters.quick_view === "new_this_month"}
                    onClick={() => applyQuickView("new_this_month")}
                />
                <StatCard
                    icon={UserMinus}
                    label="Inactive"
                    value={statsLoading ? "…" : pageStats?.inactive}
                    color="amber"
                    active={filters.quick_view === "inactive"}
                    onClick={() => applyQuickView("inactive")}
                />
                <StatCard
                    icon={BookOpen}
                    label="Customers with Orders"
                    value={statsLoading ? "…" : pageStats?.with_orders}
                    sub="At least one order"
                    color="emerald"
                    active={filters.quick_view === "with_orders"}
                    onClick={() => applyQuickView("with_orders")}
                />
            </div>

            <div className="relative z-20">
                {/* Filters */}
                <DataTableFilters
                    variant="dropdown"
                    title={
                        <div className="flex items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                <Users className="size-4" />
                            </span>
                            <div>
                                <p className="text-sm font-semibold leading-5 text-slate-800">
                                    Customer List
                                </p>
                                {activeFilterCount > 0 ? (
                                    <p className="text-xs font-normal leading-4 text-slate-500">
                                        {activeFilterCount}{" "}
                                        {activeFilterCount === 1 ? "filter" : "filters"} applied
                                    </p>
                                ) : null}
                            </div>
                        </div>
                    }
                    fields={filterFields}
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    onChange={clearQuickView}
                    onSearch={submitSearch}
                    onReset={resetFilters}
                    debounceMs={500}
                />

                <BulkActions
                    actions={bulkActions}
                    selectedIds={selectedIds}
                    onClear={clearSelection}
                    onCompleted={clearSelection}
                    can={can}
                    entityName="customer"
                    floating
                />
            </div>

            {/* Table */}
            <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkView">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                            <TableHead className="w-10 px-1 text-center md:px-1 [&:has([role=checkbox])]:pr-1">
                                <div className="flex justify-center">
                                    <Checkbox
                                        checked={
                                            isPageSelected
                                                ? true
                                                : isPagePartiallySelected
                                                  ? "indeterminate"
                                                  : false
                                        }
                                        onCheckedChange={(checked) => togglePage(checked === true)}
                                        disabled={loading || customers.length === 0}
                                        aria-label="Select all customers on this page"
                                        title="Select all customers on this page"
                                    />
                                </div>
                            </TableHead>
                            <TableHead>Customer</TableHead>
                            <TableHead>Contact Info</TableHead>
                            <TableHead>Assigned To</TableHead>
                            <TableHead>Last Order</TableHead>
                            <TableHead>Orders</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="w-36 text-center">Actions</TableHead>
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell
                                    colSpan={8}
                                    className="py-16 text-center text-sm text-slate-400"
                                >
                                    Loading customers…
                                </TableCell>
                            </TableRow>
                        ) : customers.length ? (
                            customers.map((c) => {

                                return (
                                    <TableRow
                                        key={c.id}
                                        data-state={isSelected(c.id) ? "selected" : undefined}
                                        className="group hover:bg-slate-50/60 data-[state=selected]:bg-blue-50/60"
                                    >
                                        <TableCell className="w-10 px-1 text-center [&:has([role=checkbox])]:pr-1">
                                            <div className="flex justify-center">
                                                <Checkbox
                                                    checked={isSelected(c.id)}
                                                    onCheckedChange={(checked) =>
                                                        toggleOne(c.id, checked === true)
                                                    }
                                                    aria-label={`Select ${c.name}`}
                                                    title={`Select ${c.name}`}
                                                />
                                            </div>
                                        </TableCell>
                                        {/* Customer */}
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar name={c.name} size="md" />
                                                <div className="min-w-0">
                                                    <Link
                                                        to={ROUTES.customers.profile(c.id)}
                                                        className="block truncate font-semibold text-slate-900 hover:text-sky-600 hover:underline"
                                                    >
                                                        {c.name}
                                                    </Link>
                                                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                                                        {c.customer_code}
                                                    </p>
                                                </div>
                                            </div>
                                        </TableCell>

                                        {/* Contact */}
                                        <TableCell>
                                            <div className="space-y-0.5 text-sm">
                                                <p className="text-slate-700">{c.phone || "—"}</p>
                                                <p className="text-slate-400 text-xs">
                                                    {c.email || "—"}
                                                </p>
                                            </div>
                                        </TableCell>

                                        {/* Assignment */}
                                        <TableCell>
                                            <p
                                                className={`text-sm font-medium ${c.assignee?.name ? "text-slate-700" : "text-slate-400"}`}
                                            >
                                                {c.assignee?.name || "Unassigned"}
                                            </p>
                                            {c.creator?.name ? (
                                                <p className="mt-0.5 text-[11px] text-slate-400">
                                                    Created by {c.creator.name}
                                                </p>
                                            ) : null}
                                        </TableCell>

                                        {/* Last order */}
                                        <TableCell>
                                            {c.last_order_at ? (
                                                <span className="text-xs text-slate-600">
                                                    {formatDate(c.last_order_at)}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-300">
                                                    No orders
                                                </span>
                                            )}
                                        </TableCell>

                                        {/* Orders count */}
                                        <TableCell>
                                            {c.orders_count > 0 ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                                                    {c.orders_count} order
                                                    {c.orders_count !== 1 ? "s" : ""}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-300">—</span>
                                            )}
                                        </TableCell>

                                        {/* Status */}
                                        <TableCell>
                                            <span
                                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CLS[c.status] || "bg-gray-100 text-gray-500"}`}
                                            >
                                                {c.status
                                                    ? c.status.charAt(0).toUpperCase() +
                                                      c.status.slice(1)
                                                    : "—"}
                                            </span>
                                        </TableCell>

                                        {/* Actions */}
                                        <TableCell className="text-center">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <TableViewButton
                                                    asChild
                                                    title="View customer profile"
                                                >
                                                    <Link to={ROUTES.customers.profile(c.id)}>
                                                        View
                                                    </Link>
                                                </TableViewButton>
                                                {can("customers-edit") ||
                                                can("customers-delete") ? (
                                                    <CommonListDropdown
                                                        button={
                                                            <TableMoreButton title="More actions" />
                                                        }
                                                        position="bottom"
                                                        width="w-[170px]"
                                                        items={[
                                                            can("customers-edit") && {
                                                                label: "Edit",
                                                                iconComponent: <Edit size={15} />,
                                                                onClick: () => openCustomerForm(c),
                                                            },
                                                            can("customers-delete") && {
                                                                label: "Delete",
                                                                iconComponent: <Trash2 size={15} />,
                                                                onClick: () => deleteCustomer(c),
                                                                isRed: true,
                                                            },
                                                        ].filter(Boolean)}
                                                    />
                                                ) : null}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                        ) : (
                            <TableRow>
                                <TableCell colSpan={8} className="py-16 text-center">
                                    <Users className="mx-auto mb-2 size-8 text-slate-300" />
                                    <p className="text-sm text-slate-500">No customers found.</p>
                                    {can("customers-create") ? (
                                        <button
                                            onClick={() => openCustomerForm()}
                                            className="mt-1 text-sm text-violet-600 hover:underline"
                                        >
                                            Add your first customer
                                        </button>
                                    ) : null}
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
                    onPerPageChange={changePerPage}
                />
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />

            <CustomerFormDrawer
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                customer={editingCustomer}
                onSuccess={handleFormSuccess}
            />
        </>
    );
}

function defaultFilters(overrides = {}) {
    return {
        search: "",
        status: "",
        assigned_to: "",
        order_activity: "",
        quick_view: "",
        date_from: "",
        date_to: "",
        per_page: 15,
        ...overrides,
    };
}

function buildFilterFields() {
    return [
        {
            name: "search",
            type: "search",
            placeholder: "Search name, email, phone, code…",
            showInToolbar: true,
        },
        {
            name: "status",
            type: "select",
            placeholder: "All Status",
            options: CUSTOMER_STATUS_OPTIONS,
        },
        {
            name: "order_activity",
            type: "select",
            placeholder: "All Order Activity",
            options: [
                { value: "with", label: "With Orders" },
                { value: "without", label: "Without Orders" },
            ],
        },
        {
            name: "created_range",
            type: "date-range",
            label: "Created Date",
            startName: "date_from",
            endName: "date_to",
            placeholder: "Created date range",
        },
    ];
}

function formatDate(d) {
    if (!d) return null;
    try {
        return adminFormatDate(d);
    } catch {
        return d;
    }
}
