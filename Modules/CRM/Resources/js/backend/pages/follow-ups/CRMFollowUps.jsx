import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Eye, Pencil, Plus, Trash2, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { CrmOptionBadge } from "../../components/common/CrmBadges";
import CrmStaffPerformanceLink from "../../components/common/CrmStaffPerformanceLink";
import { followUpContact, FollowUpContactLink } from "../../components/common/FollowUpContactCard";
import { hasClosedFollowUpResult, openFollowUpOutcomeModal } from "../../components/common/FollowUpOutcomeModal";
import FollowUpResultModal from "../../components/common/FollowUpResultModal";
import FollowUpViewToggle from "../../components/common/FollowUpViewToggle";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { display, toDatetimeLocal, toOptions } from "../../utils/crmFormatters";
import { buildCrmOptions, initialFormData, normalizePayload } from "../../utils/crmFormHelpers";

const ENTITY = "follow-ups";
const FALLBACK_REMINDER_OFFSET = "60";

const REMINDER_OFFSET_OPTIONS = [
    { value: "30", label: "30 minutes before" },
    { value: "60", label: "1 hour before" },
    { value: "120", label: "2 hours before" },
    { value: "1440", label: "1 day before" },
];

export default function CRMFollowUps() {
    const can = useCan();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const confirmModal = useConfirmAlertModalHook();
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [summary, setSummary] = useState(defaultSummary());
    const [lookupMeta, setLookupMeta] = useState({});
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(() => defaultFilters(searchParams.get("follow_up_scope")));
    const [loading, setLoading] = useState(true);
    const [initialLoading, setInitialLoading] = useState(true);
    const [detailFollowUp, setDetailFollowUp] = useState(null);
    const [showDetails, setShowDetails] = useState(false);
    const linkedFollowUpId = searchParams.get("follow_up_id");

    const options = useMemo(() => pageOptions(lookupMeta), [lookupMeta]);
    const filterFields = useMemo(() => buildFilterFields(options), [options]);
    const canCreate = can("crm-follow-ups-create");
    const canEdit = can("crm-follow-ups-edit");
    const canDelete = can("crm-follow-ups-delete");
    const canViewCustomers = can("customers") || can("crm-customers");
    const canViewLeads = can("crm-leads");
    const selection = useBulkSelection(rows);
    const selectedRows = rows.filter((row) => selection.selectedIds.includes(row.id));
    const assignableSelectedCount = selectedRows.filter((row) => !hasClosedFollowUpResult(row, options.follow_up_status)).length;
    const closedSelectedCount = selectedRows.length - assignableSelectedCount;

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await crmService.bulkFollowUpAction(action.key, selectedIds, values);
            const result = response.data?.data || {};
            const verb = action.key === "delete" ? "deleted" : "assigned";
            const skipped = Number(result.skipped_count || 0);
            const unchanged = Number(result.unchanged_count || 0);
            const message = `${result.processed_count || 0} follow-ups ${verb}.${unchanged ? ` ${unchanged} already assigned to this staff member.` : ""}${skipped ? ` ${skipped} unavailable or closed follow-ups skipped.` : ""}`;

            if (result.processed_count) {
                toastNotify.success(message);
            } else {
                toastNotify.info(message);
            }

            selection.clearSelection();
            const nextPage = action.key === "delete" && Number(result.processed_count) >= rows.length && page > 1 ? page - 1 : page;
            if (nextPage !== page) setPage(nextPage);
            load(nextPage, filters);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk follow-up action failed.");
            throw error;
        }
    };

    const bulkActions = [
        canEdit ? {
            key: "assign",
            label: "Assign Staff",
            icon: UserCheck,
            fields: [{ name: "assigned_to", label: "Assign To", type: "staff-select", required: true, options: toOptions(options.assigned_to || []) }],
            confirm: () => `Assign ${assignableSelectedCount} ongoing follow-ups to one staff member.${closedSelectedCount ? ` ${closedSelectedCount} closed follow-ups will be skipped.` : ""} Reminder settings will be kept.`,
            confirmLabel: "Assign Follow-ups",
            disabled: () => loading || assignableSelectedCount === 0,
            disabledReason: loading ? "Follow-ups are loading." : "Only ongoing follow-ups can be assigned.",
            handler: runBulkAction,
        } : null,
        canDelete ? {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            dialogTitle: "Delete selected follow-ups?",
            confirm: (count) => `Delete ${count} selected follow-up${count === 1 ? "" : "s"}? Their linked leads and customers will remain.`,
            confirmLabel: "Delete Follow-ups",
            disabled: () => loading,
            disabledReason: "Follow-ups are loading.",
            handler: runBulkAction,
        } : null,
    ].filter(Boolean);

    const load = (currentPage = page, currentFilters = filters) => {
        setLoading(true);
        Promise.all([
            crmService.list(ENTITY, { ...currentFilters, page: currentPage }),
            crmService.meta(crmMetaScopes.followUps),
        ])
            .then(([records, metaResponse]) => {
                const payload = records.data?.data;
                setRows(payload?.items || []);
                setMeta(payload?.meta || {});
                setSummary(normalizeSummary(payload?.summary));
                setLookupMeta(metaResponse.data?.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load follow-ups"))
            .finally(() => {
                setLoading(false);
                setInitialLoading(false);
            });
    };

    useEffect(() => {
        load(1, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (page !== 1) load(page);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    useEffect(() => {
        if (initialLoading || !linkedFollowUpId) return;

        let active = true;
        if (!/^[1-9]\d*$/.test(linkedFollowUpId)) {
            toastNotify.error("Invalid follow-up link.");
            return;
        }

        crmService.show(ENTITY, linkedFollowUpId)
            .then((response) => {
                if (!active) return;
                setShowDetails(true);
                setDetailFollowUp(response.data?.data || null);
            })
            .catch((error) => {
                if (active) toastNotify.error(error.response?.data?.message || "This follow-up is unavailable or you do not have access.");
            });

        return () => { active = false; };
    }, [initialLoading, linkedFollowUpId]);

    const closeDetails = () => {
        setDetailFollowUp(null);
        if (linkedFollowUpId) {
            setSearchParams((current) => {
                const next = new URLSearchParams(current);
                next.delete("follow_up_id");
                return next;
            }, { replace: true });
        }
    };

    const openCreateModal = () => {
        const fields = followUpFields(options);

        openFormModal({
            mode: "create",
            title: "Add Follow-up",
            buttonName: "Create",
            maxWidth: "w-[min(560px,calc(100vw-2rem))]",
            formColumns: 2,
            initialData: initialRelatedData(fields),
            fields,
            onSubmit: async ({ inputValues }) => {
                const response = await crmService.create(ENTITY, normalizeRelatedPayload(ENTITY, inputValues));
                setPage(1);
                load(1, filters);
                toastNotify.success(response.data?.message || "Follow-up created.");
                return response;
            },
        });
    };

    const openEditModal = (row) => {
        const fields = followUpFields(options, row);

        openFormModal({
            mode: "edit",
            title: "Edit Follow-up Schedule",
            description: "Update the follow-up time, assigned staff, or purpose. Use Update Follow-up to record the contact outcome and remarks.",
            buttonName: "Save Changes",
            maxWidth: "w-[min(560px,calc(100vw-2rem))]",
            formColumns: 2,
            initialData: initialRelatedData(fields, row),
            fields,
            onSubmit: async ({ inputValues }) => {
                const response = await crmService.update(ENTITY, row.id, normalizeRelatedPayload(ENTITY, inputValues));
                const updated = response.data?.data;
                setRows((current) => current.map((item) => item.id === row.id ? (updated || item) : item));
                toastNotify.success(response.data?.message || "Follow-up updated.");
                return response;
            },
        });
    };

    const openOutcomeModal = (row) => openFollowUpOutcomeModal({
        followUp: row,
        options,
        onChanged: () => load(page, filters),
    });

    const remove = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Follow-up",
            message: "This follow-up will be deleted from CRM.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            const nextPage = rows.length === 1 && page > 1 ? page - 1 : page;
            await crmService.remove(ENTITY, row.id);
            load(nextPage, filters);
            if (nextPage !== page) setPage(nextPage);
            toastNotify.success("Follow-up deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete follow-up");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const loadFirstPage = (nextFilters) => {
        if (page !== 1) {
            setPage(1);
        }

        load(1, nextFilters);
    };
    const submitSearch = (nextFilters = filters) => loadFirstPage(nextFilters);
    const changePerPage = (perPage) => {
        const nextFilters = { ...filters, per_page: Number(perPage) };
        setFilters(nextFilters);
        loadFirstPage(nextFilters);
    };
    const applySummaryFilter = (scope) => {
        const nextFilters = { ...filters, follow_up_scope: scope === "total" ? "" : scope };
        setFilters(nextFilters);
        setSearchParams(nextFilters.follow_up_scope ? { follow_up_scope: nextFilters.follow_up_scope } : {}, { replace: true });
        loadFirstPage(nextFilters);
    };
    const clearSummaryFilterOnFieldChange = (name) => {
        if (name === "follow_up_scope" || !filters.follow_up_scope) {
            return;
        }

        setFilters((current) => ({ ...current, follow_up_scope: "" }));
        setSearchParams({}, { replace: true });
    };


    return (
        <>
            <div className="space-y-4">
                <PageHeader title="Follow-ups" description="Schedule customer follow-ups and update outcomes after contact." canCreate={canCreate} onCreate={openCreateModal} />
                <SummaryCards activeScope={filters.follow_up_scope || "total"} loading={initialLoading} onSelect={applySummaryFilter} summary={summary} />
                <div className="relative">
                    <DataTableFilters
                        title={<FollowUpViewToggle active="list" />}
                        variant="dropdown" fields={filterFields} filters={filters} setFilters={setFilters} manual={false} onChange={clearSummaryFilterOnFieldChange} onSearch={submitSearch} debounceMs={500}
                    />
                    <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="follow-up" entityNamePlural="follow-ups" floating />
                </div>
                <DataTable columns={columns()} data={rows} loading={loading} selection={canEdit || canDelete ? { ...selection, disabled: loading, entityName: "follow-up", selectAllLabel: "Select all follow-ups on this page" } : undefined} tableClassName="min-w-full table-fixed" renderRow={(row) => (
                    <FollowUpRow
                        key={row.id}
                        canDelete={canDelete}
                        canEdit={canEdit}
                        followUpStatuses={options.follow_up_status}
                        lookupMeta={lookupMeta}
                        navigate={navigate}
                        onDelete={remove}
                        onEdit={openEditModal}
                        onLogOutcome={openOutcomeModal}
                        onView={(row) => { setShowDetails(true); setDetailFollowUp(row); }}
                        onViewResult={(row) => { setShowDetails(false); setDetailFollowUp(row); }}
                        permissions={{ canViewCustomers, canViewLeads }}
                        row={row}
                    />
                )} notFoundMessage="No follow-ups found." />
                <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={changePerPage} className="-mt-4 rounded-b border border-t-0 bg-white" />
            </div>
            <FollowUpResultModal
                followUp={detailFollowUp}
                meta={lookupMeta}
                details={showDetails}
                onClose={closeDetails}
                onUpdate={canEdit && detailFollowUp && !hasClosedFollowUpResult(detailFollowUp, options.follow_up_status)
                    ? (row) => { closeDetails(); openOutcomeModal(row); }
                    : undefined}
                relatedRecord={detailFollowUp ? <RelatedRecordLink info={getRelatedRecordInfo(detailFollowUp)} navigate={navigate} permissions={{ canViewCustomers, canViewLeads }} /> : null}
            />
            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
        </>
    );
}

function followUpFields(options, row = null) {
    const editing = Boolean(row);
    const reminderOptions = reminderConfig(options);
    const minFollowUpAt = editing ? minEditableDatetime(row.follow_up_at) : "now";

    return [
        { name: "follow_up_type", label: "Contact Method", errorMessage: "Contact method is required", type: "select", required: true, options: selectOptions(options.follow_up_type)},
        { name: "related_entity", label: "Related To Type", type: "select", required: true, options: relatedEntityOptions() },
        relatedRecordField("related_lead_id", "lead", "Select Lead"),
        relatedRecordField("related_customer_id", "customer", "Select Customer"),
        { name: "follow_up_at", label: "Contact / Follow-up Time", type: "datetime-local", required: true, min: minFollowUpAt, placeholder: "Select date and time" },
        { name: "assigned_to", label: "Assigned To", type: "select", options: selectOptions(options.assigned_to) },
        {
            name: "description",
            label: "Follow-up Purpose",
            type: "textarea",
            placeholder: "Enter why staff should follow up.",
            rows: 2,
            colSpan: "full",
        },

        {
            name: "send_reminder",
            label: "",
            type: "checkbox",
            options: [{ value: "true", label: "Send reminder" }],
            default: reminderOptions.enabled ? ["true"] : [],
            colSpan: "full",
        },
        {
            name: "reminder_offset_minutes",
            label: "Remind Before",
            type: "select",
            options: REMINDER_OFFSET_OPTIONS,
            default: reminderOptions.offset,
            onDepend: { dependField: "send_reminder", value: "true" },
        },
        ...(reminderOptions.channels.length > 0 ? [{
            name: "reminder_channels",
            label: "Additional Channels",
            type: "checkbox",
            options: reminderOptions.channels,
            default: reminderOptions.defaultChannels,
            onDepend: { dependField: "send_reminder", value: "true" },
        }] : []),
    ];
}

function buildFilterFields(options) {
    return [
        { name: "search", type: "text", placeholder: "Search follow-ups...", showInToolbar: true },
        { name: "date", type: "date", placeholder: "Follow-up Date", showInToolbar: true },
        { name: "status", type: "select", placeholder: "All Status", options: toOptions(options.follow_up_status || []), showInToolbar: true },
        { name: "assigned_to", type: "select", placeholder: "All Staff", options: toOptions(options.assigned_to || []) },

    ];
}

function columns() {
    return [
        { label: "Type", minWidth: "80px" },
        { label: "Related Record", minWidth: "240px" },
        { label: "Purpose", minWidth: "200px" },
        { label: "Follow-up Date", minWidth: "180px" },
        { label: "Reminder", minWidth: "150px" },
        { label: "Status", minWidth: "160px" },
        { label: "Assigned To", minWidth: "160px" },
        { label: "Actions", width: "240px", minWidth: "240px", className: "text-right" },
    ];
}

function FollowUpRow({
    row,
    lookupMeta,
    navigate,
    onView,
    onViewResult,
    onLogOutcome,
    onEdit,
    onDelete,
    permissions,
    canEdit,
    canDelete,
    followUpStatuses,
}) {
    const typeLabel = display(row.follow_up_type);
    const description = display(row.description);
    const followUpDate = formatDateTime(row.follow_up_at);
    const reminder = reminderSummary(row);
    const statusLabel = display(row.status);
    const assignedTo = assignedStaffLabel(row);
    const relatedRecord = getRelatedRecordInfo(row);
    const contact = followUpContact(row);
    const closedResult = hasClosedFollowUpResult(row, followUpStatuses);
    const scheduledAt = new Date(row.follow_up_at).getTime();
    const overdue = !closedResult && Number.isFinite(scheduledAt) && scheduledAt < Date.now();
    const nextScheduled = Boolean(row.metadata?.next_follow_up_id);

    return (
        <DataTableRow>
            <DataTableCell truncate title={typeLabel}>
                <CrmOptionBadge value={row.follow_up_type} group="follow_up_types" meta={lookupMeta} />
            </DataTableCell>
            <DataTableCell className="whitespace-normal" title={relatedRecord.label}>
                <RelatedRecordLink info={relatedRecord} navigate={navigate} permissions={permissions} compact />
                {contact.phone || contact.email || contact.whatsapp ? (
                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                        <FollowUpContactLink kind={contact.phone ? "phone" : "email"} value={contact.phone || contact.email} compact />
                        <FollowUpContactLink kind="whatsapp" value={contact.whatsapp} compact />
                    </div>
                ) : null}
            </DataTableCell>
            <DataTableCell className="whitespace-normal" title={description}>
                <span className="line-clamp-2 break-words leading-5">{description}</span>
            </DataTableCell>
            <DataTableCell title={followUpDate}>
                <span className="block truncate">{followUpDate}</span>
                {overdue ? <span className="mt-1 inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">Overdue</span> : null}
            </DataTableCell>
            <DataTableCell truncate title={reminder}>{reminder}</DataTableCell>
            <DataTableCell className="whitespace-normal" title={statusLabel}>
                <CrmOptionBadge value={row.status} group="follow_up_statuses" meta={lookupMeta} />
                {nextScheduled ? <span title="Next follow-up scheduled" className="mt-1 block text-xs leading-4 text-muted-foreground">Next scheduled</span> : null}
            </DataTableCell>
            <DataTableCell className="whitespace-normal" title={assignedTo}>
                <span className="line-clamp-2 break-words leading-5"><CrmStaffPerformanceLink staffId={row.assigned_to} name={assignedTo} /></span>
            </DataTableCell>
            <DataTableCell className="max-w-none">
                <div className="flex min-w-max items-center justify-end gap-1">
                    {closedResult ? (
                        <TableViewButton title="View follow-up details" onClick={() => onViewResult(row)}>
                            View Details
                        </TableViewButton>
                    ) : canEdit ? (
                        <Button type="button" size="sm" className="text-xs" title="Update follow-up outcome and remarks" onClick={() => onLogOutcome(row)}>
                            <CheckCircle2 className="size-4" />
                            Update Follow-up
                        </Button>
                    ) : null}
                    <FollowUpActionDropdown
                        row={row}
                        onView={onView}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        showDetails={!closedResult}
                    />
                </div>
            </DataTableCell>
        </DataTableRow>
    );
}

function FollowUpActionDropdown({ row, onView, onEdit, onDelete, canEdit, canDelete, showDetails }) {
    const items = [
        showDetails ? {
            iconComponent: <Eye size={16} />,
            label: "Details",
            onClick: () => onView(row),
        } : null,
        canEdit ? {
            iconComponent: <Pencil size={16} className="text-blue-500" />,
            label: "Edit",
            onClick: () => onEdit(row),
        } : null,
        canDelete ? {
            iconComponent: <Trash2 size={16} />,
            label: "Delete",
            onClick: () => onDelete(row),
            isRed: true,
        } : null,
    ].filter(Boolean);

    if (items.length === 0) {
        return null;
    }

    return (
        <CommonListDropdown
            button={<TableMoreButton title="More follow-up actions" />}
            position="bottom"
            width="w-[170px]"
            items={items}
        />
    );
}

function PageHeader({ title, description, canCreate, onCreate }) {
    return (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
                <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            </div>
            <div className="flex flex-wrap gap-2">
                {canCreate ? <Button type="button" title={`Add ${title}`} onClick={onCreate}><Plus />Add Follow-up</Button> : null}
            </div>
        </div>
    );
}

function SummaryCards({ activeScope, loading, onSelect, summary }) {
    const cards = [
        { key: "total", label: "Total Follow-ups", value: summary.total, helper: "Everything in the list", icon: ClipboardList, tone: "border-sky-100 bg-sky-50 text-sky-700", active: "ring-sky-200" },
        { key: "today", label: "Today's Follow-ups", value: summary.today, helper: "To do today", icon: CalendarClock, tone: "border-blue-100 bg-blue-50 text-blue-700", active: "ring-blue-200" },
        { key: "overdue", label: "Overdue", value: summary.overdue, helper: "Past the planned date, do these first", icon: AlertTriangle, tone: "border-red-100 bg-red-50 text-red-700", active: "ring-red-200" },
        { key: "upcoming", label: "Upcoming", value: summary.upcoming, helper: summary.upcoming_days ? `In the next ${summary.upcoming_days} days` : "From tomorrow onward", icon: CalendarClock, tone: "border-indigo-100 bg-indigo-50 text-indigo-700", active: "ring-indigo-200" },
    ];

    return (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {cards.map((card) => {
                const Icon = card.icon;
                const active = activeScope === card.key;

                return (
                    <button
                        key={card.key}
                        type="button"
                        title={`${card.label}: ${card.helper}`}
                        aria-pressed={active}
                        className={`rounded-md border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md sm:p-4 ${active ? `ring-2 ${card.active}` : ""}`}
                        onClick={() => onSelect(card.key)}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-500">{card.label}</p>
                                <p className="mt-2 text-2xl font-semibold text-slate-900">{loading ? "-" : numberFormat(card.value)}</p>
                                <p className="mt-1 hidden text-xs text-slate-400 sm:block">{card.helper}</p>
                            </div>
                            <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-md border sm:flex ${card.tone}`}>
                                <Icon size={18} />
                            </span>
                        </div>
                    </button>
                );
            })}
        </div>
    );
}

function pageOptions(meta) {
    return {
        ...buildCrmOptions(meta),
    };
}

function defaultFilters(scope = "") {
    return { search: "", status: "", assigned_to: "", date: "", follow_up_scope: ["pending", "today", "overdue", "upcoming", "assigned"].includes(scope) ? scope : "", per_page: 15 };
}

function defaultSummary() {
    return { total: 0, pending: 0, today: 0, overdue: 0, upcoming: 0 };
}

function normalizeSummary(summary = {}) {
    return {
        total: Number(summary.total || 0),
        pending: Number(summary.pending || 0),
        today: Number(summary.today || 0),
        overdue: Number(summary.overdue || 0),
        upcoming: Number(summary.upcoming || 0),
        upcoming_days: summary.upcoming_days ?? null,
    };
}

function numberFormat(value) {
    return new Intl.NumberFormat().format(Number(value || 0));
}

function relatedEntityOptions() {
    return [
        { value: "lead", label: "Lead" },
        { value: "customer", label: "Customer" },
    ];
}

function relatedRecordField(name, relatedEntity, placeholder) {
    return {
        name,
        label: "Related Record",
        type: "async-searchable-select",
        endpoint: `/crm/related-records/${relatedEntity}`,
        remoteSearch: true,
        placeholder,
        searchPlaceholder: `Search ${placeholder.toLowerCase()}...`,
        emptyMessage: `No ${placeholder.toLowerCase()} found.`,
        onDepend: { dependField: "related_entity", value: relatedEntity },
        colSpan: "full",

    };
}

function initialRelatedData(fields, row = {}) {
    const values = initialFormData(fields, row);
    const optionsField = fields.find((field) => field.name === "reminder_channels") || {};
    const defaultChannels = optionsField.default || [];
    const defaultOffset = fields.find((field) => field.name === "reminder_offset_minutes")?.default || FALLBACK_REMINDER_OFFSET;
    const sendReminderDefault = fields.find((field) => field.name === "send_reminder")?.default || [];
    const relatedEntity = inferRelatedEntity(row) || "lead";
    values.related_entity = relatedEntity;
    values.related_lead_id = relatedEntity === "lead" ? idValue(row.related_id) : "";
    values.related_customer_id = relatedEntity === "customer" ? idValue(row.related_id) : "";
    values.send_reminder = row.id ? (row.remind_at ? ["true"] : []) : sendReminderDefault;
    values.reminder_offset_minutes = idValue(row.reminder_offset_minutes || defaultOffset);
    values.reminder_channels = Array.isArray(row.reminder_channels) && row.reminder_channels.length > 0
        ? row.reminder_channels
        : defaultChannels;
    return values;
}

function normalizeRelatedPayload(entity, inputValues) {
    const values = { ...inputValues };
    values.send_reminder = Array.isArray(values.send_reminder) && values.send_reminder.includes("true");

    if (!values.send_reminder) {
        values.reminder_channels = [];
        delete values.reminder_offset_minutes;
    }

    if (values.related_entity) {
        values.related_id = values[`related_${values.related_entity}_id`];
    }
    delete values.related_lead_id;
    delete values.related_customer_id;
    return normalizePayload(entity, values);
}

function getRelatedRecordInfo(row) {
    const entity = inferRelatedEntity(row);
    const related = row.related || {};
    const code = entity === "customer" ? related.customer_code : related.lead_code;
    const name = related.name || related.company_name || related.subject;
    const recordLabel = [code, name].filter(Boolean).join(" - ");

    return {
        entity,
        id: recordLabel ? row.related_id : null,
        label: recordLabel || (entity ? `Deleted ${entity}` : "-"),
    };
}

function RelatedRecordLink({ info, navigate, permissions = {}, compact = false }) {
    const path = relatedRecordPath(info, permissions);
    const textClassName = compact ? "line-clamp-2 whitespace-normal break-words leading-5" : "whitespace-normal break-words";

    if (!path) {
        return <span className={textClassName}>{info.label}</span>;
    }

    return (
        <button
            type="button"
            title={`Open related ${info.entity}: ${info.label}`}
            className={`${textClassName} cursor-pointer text-left hover:underline`}
            onClick={() => navigate(path)}
        >
            {info.label}
        </button>
    );
}

function relatedRecordPath(info, permissions = {}) {
    if (info.entity === "lead" && info.id && permissions.canViewLeads) {
        return `/admin/crm/leads/${info.id}`;
    }

    if (info.entity === "customer" && info.id && permissions.canViewCustomers) {
        return `/admin/customers/${info.id}/profile`;
    }

    return null;
}

function inferRelatedEntity(row = {}) {
    const relatedType = String(row?.related_type || "").toLowerCase();
    if (relatedType.includes("lead")) return "lead";
    if (relatedType.includes("customer")) return "customer";
    return "";
}

function assignedStaffLabel(row) {
    return row.assigned_staff?.name || display(row.assigned_to);
}

function idValue(value) {
    return value === undefined || value === null ? "" : String(value);
}

function selectOptions(values = []) {
    return [{ value: "", label: "Select" }, ...toOptions(values)];
}

function minEditableDatetime(value) {
    const savedDate = new Date(value);

    if (Number.isNaN(savedDate.getTime())) {
        return "now";
    }

    return savedDate < new Date() ? toDatetimeLocal(value) || "now" : "now";
}

function reminderConfig(options = {}) {
    const crmReminderDefaults = options.crm_settings?.notifications || {};
    const channels = options.notification_channels || [];
    const configuredChannels = new Set(channels.map((option) => option.value));
    const defaultChannels = (crmReminderDefaults.follow_up_reminder_channels || [])
        .filter((channel) => configuredChannels.has(channel));

    return {
        enabled: crmReminderDefaults.follow_up_reminders_enabled !== false,
        offset: String(crmReminderDefaults.follow_up_reminder_offset_minutes || FALLBACK_REMINDER_OFFSET),
        channels,
        defaultChannels,
    };
}

function reminderSummary(row) {
    if (!row.remind_at) {
        return "No reminder";
    }

    const offset = REMINDER_OFFSET_OPTIONS.find((option) => String(option.value) === String(row.reminder_offset_minutes));
    const channels = Array.isArray(row.reminder_channels)
        ? row.reminder_channels.map((channel) => display(channel)).join(", ")
        : "";

    return `${offset?.label || formatDateTime(row.remind_at)}${channels ? ` + ${channels}` : ""}`;
}
