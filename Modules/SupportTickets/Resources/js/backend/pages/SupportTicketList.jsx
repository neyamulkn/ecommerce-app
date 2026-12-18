import { Inbox, MoreHorizontal, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableViewButton, TableMoreButton } from "@backend/components/ui/buttons";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { useModuleOptions } from "@backend/components/input/ModuleSelect";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { labelize, PRIORITIES, STATUSES, supportTicketService } from "../services/supportTicketService";
import SupportTicketDrawer from "./SupportTicketDrawer";
import SupportTicketFormModal from "./SupportTicketFormModal";

const statusStyle = { open: "bg-blue-50 text-blue-700", in_progress: "bg-violet-50 text-violet-700", pending: "bg-amber-50 text-amber-700", resolved: "bg-emerald-50 text-emerald-700", closed: "bg-slate-100 text-slate-500" };
const prioStyle   = { low: "bg-slate-100 text-slate-500", medium: "bg-blue-50 text-blue-700", high: "bg-amber-50 text-amber-700", urgent: "bg-red-50 text-red-700" };

function TicketSlaBadge({ ticket }) {
    if (["resolved", "closed"].includes(ticket.status)) {
        return <span className="text-xs font-semibold text-emerald-600">Completed</span>;
    }

    const waitingForFirstReply = !ticket.first_response_at;
    const deadline = waitingForFirstReply ? ticket.first_response_due_at : ticket.due_at;
    const recordedBreach = waitingForFirstReply ? ticket.first_response_breached_at : ticket.resolution_breached_at;
    if (!deadline) return <span className="text-xs text-slate-400">Not set</span>;

    const minutes = Math.ceil((new Date(deadline).getTime() - Date.now()) / 60000);
    const breached = Boolean(recordedBreach) || minutes <= 0;
    const absoluteMinutes = Math.abs(minutes);
    const duration = absoluteMinutes < 60
        ? `${absoluteMinutes}m`
        : absoluteMinutes < 1440
            ? `${Math.ceil(absoluteMinutes / 60)}h`
            : `${Math.ceil(absoluteMinutes / 1440)}d`;
    const action = waitingForFirstReply ? "Reply" : "Resolve";

    return (
        <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${breached ? "bg-red-50 text-red-700" : minutes <= 120 ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
            {breached ? `${action} overdue ${duration}` : `${action} in ${duration}`}
        </span>
    );
}
/* ── shortcut filter tabs ── */
const QUICK_TABS = [
    { value: "",                   label: "All",               dot: "bg-slate-400",   active: "bg-slate-900 text-white",                               inactive: "border-slate-200 text-slate-600 hover:bg-slate-50"              },
    { value: "open",               label: "Open",              dot: "bg-blue-500",    active: "bg-blue-600 text-white",                                inactive: "border-slate-200 text-slate-600 hover:bg-blue-50"               },
    { value: "in_progress",        label: "In Progress",       dot: "bg-violet-500",  active: "bg-violet-600 text-white",                              inactive: "border-slate-200 text-slate-600 hover:bg-violet-50"             },
    { value: "pending",            label: "Pending",           dot: "bg-amber-400",   active: "bg-amber-500 text-white",                               inactive: "border-slate-200 text-slate-600 hover:bg-amber-50"              },
    { value: "awaiting_response",  label: "Awaiting Customer", dot: "bg-orange-400",  active: "bg-orange-500 text-white",                              inactive: "border-slate-200 text-slate-600 hover:bg-orange-50"             },
    { value: "resolved",           label: "Resolved",          dot: "bg-emerald-500", active: "bg-emerald-600 text-white",                             inactive: "border-slate-200 text-slate-600 hover:bg-emerald-50"            },
    { value: "closed",             label: "Closed",            dot: "bg-slate-400",   active: "bg-slate-500 text-white",                               inactive: "border-slate-200 text-slate-600 hover:bg-slate-100"             },
];

export default function SupportTicketList({ scope } = {}) {
    const navigate     = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const confirmModal = useConfirmAlertModalHook();
    const can = useCan();
    const { options: moduleOptions } = useModuleOptions();
    const [items,      setItems]      = useState([]);
    const [meta,       setMeta]       = useState();
    const [loading,    setLoading]    = useState(true);
    const [page,       setPage]       = useState(1);
    const [filters, setFilters] = useState({ search: "", status: "", priority: "", module: "", assigned_to: searchParams.get("assigned_to") || "", date_from: searchParams.get("date_from") || "", date_to: searchParams.get("date_to") || "", per_page: 15, ...(scope ? { scope } : {}) });
    const [categories, setCategories] = useState([]);
    const [modal,      setModal]      = useState({ open: false, ticket: null });
    const [drawer,     setDrawer]     = useState({ open: false, ticketId: null });
    const [counts, setCounts] = useState({ open: 0, in_progress: 0, awaiting_response: 0, pending: 0, resolved: 0, closed: 0 });
    const [loadError, setLoadError] = useState("");
    const selection = useBulkSelection(items);
    const selectedRows = useMemo(
        () => items.filter((item) => selection.selectedIds.includes(item.id)),
        [items, selection.selectedIds]
    );

    /* load categories for the form */
    useEffect(() => {
        supportTicketService.categories()
            .then(res => setCategories(res.data?.data || []))
            .catch(() => toastNotify.error("Could not load ticket categories."));
    }, []); // eslint-disable-line

    const fetchItems = async (p = page, f = filters) => {
        setLoading(true);
        try {
            const res = await supportTicketService.list({ ...f, page: p });
            setLoadError("");
            setItems(res.data?.data?.items || []);
            setMeta(res.data?.data?.meta);
            setCounts(res.data?.data?.scope_counts || {});
        } catch (error) {
            setItems([]);
            setMeta({ current_page: p, last_page: 1, total: 0, per_page: Number(f.per_page) || 15 });
            setCounts({});
            setLoadError(error.response?.data?.message || "Could not load support tickets.");
        } finally { setLoading(false); }
    };

    /* apply quick tab filter */
    const applyTab = (statusValue) => {
        const next = { ...filters, status: statusValue };
        setFilters(next);
        page === 1 ? fetchItems(1, next) : setPage(1);
    };

    useEffect(() => { fetchItems(page); }, [page]); // eslint-disable-line

    const submitSearch  = (f = filters) => page === 1 ? fetchItems(1, f) : setPage(1);
    const changePerPage = (v) => { const f = { ...filters, per_page: Number(v) }; setFilters(f); page === 1 ? fetchItems(1, f) : setPage(1); };

    const changeStatus = async (item, status) => {
        try {
            await supportTicketService.updateStatus(item.id, status);
            setItems(prev => prev.map(r => r.id === item.id ? { ...r, status } : r));
            toastNotify.success(`Ticket marked as ${labelize(status)}.`);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Status update failed.");
        }
    };

    const deleteItem = async (item) => {
        const ok = await confirmModal.configAlertModal({ title: "Delete Ticket", message: `Delete "${item.ticket_number}"? This cannot be undone.`, type: "danger", confirmText: "Delete", cancelText: "Cancel" });
        if (!ok) return;
        try { await supportTicketService.destroy(item.id); toastNotify.success("Ticket deleted."); fetchItems(); }
        catch (err) { toastNotify.error(err.response?.data?.message || "Delete failed."); }
        finally { confirmModal.handleAlertClose(); }
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await supportTicketService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.data?.message || `${selectedIds.length} tickets updated.`);
            await fetchItems();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk ticket action failed.");
            throw error;
        }
    };

    const bulkActions = [
        can("support-tickets-status") ? {
            key: "change_status",
            label: "Change status",
            icon: RefreshCw,
            dialogTitle: "Update selected tickets",
            confirm: (count) => `Choose a status for ${count} selected tickets.`,
            confirmLabel: "Update tickets",
            fields: [{ name: "status", label: "Status", type: "select", required: true, options: STATUSES }],
            handler: runBulkAction,
        } : null,
        can("support-tickets-delete") ? {
            key: "delete_resolved",
            label: "Delete resolved",
            icon: Trash2,
            variant: "danger",
            disabled: ({ selectedRows: rows }) => rows.some((row) => !["resolved", "closed"].includes(row.status)),
            disabledReason: "Only resolved or closed tickets can be bulk deleted.",
            dialogTitle: "Delete resolved tickets?",
            confirm: (count) => `Move ${count} selected resolved tickets to trash?`,
            confirmLabel: "Delete tickets",
            handler: runBulkAction,
        } : null,
    ].filter(Boolean);

    const openCreate  = ()          => setModal({ open: true, ticket: null });
    const openEdit    = (ticket)    => setModal({ open: true, ticket });
    const closeModal  = (saved = false) => { setModal({ open: false, ticket: null }); if (saved) fetchItems(); };
    const openDrawer  = (ticketId)  => setDrawer({ open: true, ticketId });
    const closeDrawer = ()          => setDrawer({ open: false, ticketId: null });

    const rowStart = ((meta?.current_page || page) - 1) * Number(filters.per_page) + 1;

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold">All Tickets</h1>
                    <p className="text-sm text-slate-500">Manage all customer support tickets across every module.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" className="gap-2" onClick={() => navigate("/admin/support-tickets/inbox")} title="Open support inbox view">
                        <Inbox size={16} />Inbox View
                    </Button>
                    {can("support-tickets-create") && (
                        <Button className="gap-2" onClick={openCreate} title="Create support ticket">
                            <Plus size={16} />New Ticket
                        </Button>
                    )}
                </div>
            </div>

            {/* ── shortcut status tabs ── */}
            <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-0.5">
                {QUICK_TABS.map((tab) => {
                    const isActive = filters.status === tab.value;
                    const count    = tab.value === ""
                        ? Object.values(counts).reduce((s, n) => s + n, 0)
                        : counts[tab.value] ?? 0;
                    return (
                        <button
                            key={tab.value}
                            type="button"
                            onClick={() => applyTab(tab.value)}
                            className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors ${isActive ? tab.active : tab.inactive}`}
                        >
                            {/* status dot — hidden on active since bg color communicates status */}
                            {!isActive && <span className={`h-2 w-2 rounded-full ${tab.dot}`} />}
                            {tab.label}
                            {/* count badge */}
                            <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none ${isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>
                                {count}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="relative z-20"><DataTableFilters
                title="Support Ticket List"
                variant="dropdown"
                fields={[
                    { name: "search",   type: "text",   placeholder: "Search ticket no, subject, customer…", showInToolbar: true },
                    { name: "priority", type: "select", placeholder: "All Priorities",options: PRIORITIES.map(p => ({ value: p.value, label: p.label })) },
                    { name: "module",   type: "select", placeholder: "All Modules",   options: moduleOptions },
                    { name: "assigned_to", type: "staff-select", label: "Assigned Staff", status: "", placeholder: "All assigned staff" },
                    { name: "created_period", type: "date-range", label: "Created Date", startName: "date_from", endName: "date_to", placeholder: "Select created date range" },
                ]}
                filters={filters} setFilters={setFilters} manual={false} onSearch={submitSearch} debounceMs={400}
                onReset={() => {
                    const reset = { search: "", status: "", priority: "", module: "", assigned_to: "", date_from: "", date_to: "", per_page: 15, ...(scope ? { scope } : {}) };
                    setFilters(reset);
                    setSearchParams({}, { replace: true });
                    submitSearch(reset);
                }}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="ticket" entityNamePlural="tickets" floating /></div>
            {loadError && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>}

            <DataTable
                columns={[
                    { label: "#",           width: "44px"  },
                    { label: "Ticket",      width: "280px" },
                    { label: "Customer",    width: "160px" },
                    { label: "Module",      width: "110px" },
                    { label: "Category",    width: "140px" },
                    { label: "Priority",    width: "100px" },
                    { label: "Assigned",    width: "110px" },
                    { label: "SLA",         width: "130px" },
                    { label: "Status",      width: "120px" },
                    { label: "Actions",     width: "110px", className: "text-center" },
                ]}
                data={items} loading={loading}
                selection={{ ...selection, disabled: loading, entityName: "ticket" }}
                renderRow={(item, index) => (
            <DataTableRow key={item.id}>
            <DataTableCell className="text-slate-400">{rowStart + index}</DataTableCell>
            <DataTableCell>
                            <button type="button" onClick={() => openDrawer(item.id)} className="text-left group">
                                <p className="line-clamp-1 font-medium text-slate-900 group-hover:text-cPrimary600 dark:text-white">{item.subject}</p>
                                <p className="font-mono text-xs text-slate-400">{item.ticket_number}</p>
                            </button>
                        </DataTableCell>
            <DataTableCell>
                            <p className="text-sm">{item.customer_name}</p>
                        </DataTableCell>
            <DataTableCell>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{labelize(item.module)}</span>
                        </DataTableCell>
            <DataTableCell className="text-sm text-slate-500">{item.category?.name || "—"}</DataTableCell>
            <DataTableCell>
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${prioStyle[item.priority] || "bg-slate-100 text-slate-500"}`}>{labelize(item.priority)}</span>
                        </DataTableCell>
            <DataTableCell className="text-sm text-slate-500">{item.assignee?.name || item.assigned_to || <span className="italic text-slate-300">Unassigned</span>}</DataTableCell>
            <DataTableCell>
                            <TicketSlaBadge ticket={item} />
                        </DataTableCell>
            <DataTableCell>
                            <button type="button" disabled={!can("support-tickets-status")} title={can("support-tickets-status") ? "Advance ticket status" : "Ticket status"} onClick={() => changeStatus(item, item.status === "open" ? "in_progress" : item.status === "in_progress" ? "resolved" : "open")} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[item.status] || "bg-slate-100 text-slate-500"}`}>
                                {labelize(item.status)}
                            </button>
                        </DataTableCell>
            <DataTableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5">
                                <TableViewButton title="View ticket" onClick={() => openDrawer(item.id)}>
                                    View
                                </TableViewButton>
                                <CommonListDropdown
                                    button={<TableMoreButton title="More actions" />}
                                    position="bottom"
                                    width="w-[170px]"
                                    items={[
                                        can("support-tickets-edit") ? { iconComponent: <Pencil size={15} />, label: "Edit ticket", onClick: () => openEdit(item) } : null,
                                        can("support-tickets-delete") ? { iconComponent: <Trash2 size={15} />, label: "Delete ticket", onClick: () => deleteItem(item), isRed: true } : null,
                                    ].filter(Boolean)}
                                />
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
                notFoundMessage="No tickets found."
            />
            <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={changePerPage} className="-mt-4 rounded-b border border-t-0 bg-white dark:bg-cDarkView" />
            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />

            <SupportTicketFormModal
                open={modal.open}
                ticket={modal.ticket}
                categories={categories}
                onClose={closeModal}
            />

            <SupportTicketDrawer
                open={drawer.open}
                ticketId={drawer.ticketId}
                onClose={closeDrawer}
                onDeleted={() => { closeDrawer(); fetchItems(); }}
            />
        </div>
    );
}
