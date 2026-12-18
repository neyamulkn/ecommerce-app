import { AlarmClock, AlertTriangle, CalendarPlus, CircleDot, CircleSlash2, Pencil, Phone, Plus, RefreshCw, TrendingUp, Trash2, UserCheck, UserRoundPlus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import ImportExportActions from "@backend/components/import-export/ImportExportActions";
import InlineStatusSelect from "@backend/components/input/InlineStatusSelect";
import LocationSelect from "@backend/components/input/LocationSelect";
import StaffSelect from "@backend/components/input/StaffSelect";
import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import TagsInput from "@backend/components/input/TagsInput";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import { Checkbox } from "@backend/components/ui/checkbox";
import { Spinner } from "@backend/components/ui/spinner";
import { useAuth } from "@backend/contexts/AuthContext";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { AppModal } from "@backend/modal/AppModal";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatDate, formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { openLeadFollowUpForm } from "./components/lead-details/LeadFollowUpsTab";
import CrmStaffPerformanceLink from "../../components/common/CrmStaffPerformanceLink";
import { FollowUpContactLink } from "../../components/common/FollowUpContactCard";
import LeadColumnPicker from "../../components/leads/LeadColumnPicker";
import { openLeadConversionModal, openLeadLostModal } from "../../components/leads/leadOutcomeModals";
import LeadViewToggle from "../../components/leads/LeadViewToggle";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { display, interestedServiceLabel, label as formatLabel, toOptions } from "../../utils/crmFormatters";
import { buildCrmOptions, initialFormData, normalizePayload } from "../../utils/crmFormHelpers";
import { confirmDuplicateLeadIfNeeded, leadDuplicateFieldHint } from "../../utils/leadDuplicateChecks";
import { leadListFilterValue, normalizeLeadListFilters } from "../../utils/leadListFilters";

const FIXED_LEAD_OUTCOMES = ["converted", "won", "lost"];
const LEAD_WORK_FILTERS = [
    { value: "today", label: "Today's Follow-ups" },
    { value: "overdue", label: "Overdue Follow-ups" },
    { value: "upcoming", label: "Upcoming (From Tomorrow)" },
    { value: "no_follow_up", label: "No Follow-up Scheduled" },
    { value: "not_contacted", label: "No Contact in 7 Days" },
];
const LEAD_FORM_SECTIONS = [
    {
        title: "Contact Information",
        description: "Start with the lead name and the best way to contact them.",
        fields: ["name", "phone", "email", "whatsapp_number"],
    },
    {
        title: "Lead Details",
        description: "Choose where the lead came from, what they need, and who will handle it.",
        fields: ["source", "interested_module", "priority", "tags", "assigned_to", "status", "description"],
    },
];
const LEAD_IMPORT_EXPORT_ADAPTER = {
    key: "crm-leads",
    singularLabel: "Lead",
    pluralLabel: "Leads",
    existingRecordMatchHelp: "A matching lead code, email, or phone is treated as an existing lead. If none is provided, the same lead name and source are used.",
    meta: crmService.leadImportExportMeta,
    downloadTemplate: crmService.downloadLeadImportTemplate,
    importFile: crmService.importLeads,
    confirmImport: crmService.confirmLeadImport,
    processImportBatch: crmService.processLeadImportBatch,
    continueImportInBrowser: crmService.continueLeadImportInBrowser,
    continueExportSynchronously: crmService.continueLeadExportSynchronously,
    countExportRecords: crmService.countLeadExportRecords,
    exportFile: crmService.exportLeads,
    operationStatus: crmService.leadImportExportOperation,
    activeImportOperation: crmService.activeLeadImportOperation,
    downloadOperation: crmService.downloadLeadImportExportOperation,
    downloadImportReport: crmService.downloadLeadImportReport,
};

export default function CRMLeads() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const canConvert = can("crm-leads-convert");
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [summary, setSummary] = useState({});
    const [scheduleResult, setScheduleResult] = useState(null);
    const [lookupMeta, setLookupMeta] = useState({});
    // Filters and page live in the URL, so returning from a lead restores the same list.
    const [page, setPage] = useState(() => pageFromSearchParams(searchParams));
    const [filters, setFilters] = useState(() => filtersFromSearchParams(searchParams));
    const [columnPrefs, setColumnPrefs] = useState(readLeadColumnPrefs);
    // Columns tied to a permission (e.g. Notes) are only offered to people who have it.
    const availableColumns = useMemo(
        () => LEAD_TABLE_COLUMNS.filter((column) => !column.permission || can(column.permission)),
        [can]
    );
    const visibleColumns = useMemo(() => {
        const columnsByKey = new Map(availableColumns.map((column) => [column.key, column]));

        return columnPrefs.order
            .filter((key) => columnPrefs.visible.includes(key))
            .map((key) => columnsByKey.get(key))
            .filter(Boolean);
    }, [availableColumns, columnPrefs]);
    const includeNotes = visibleColumns.some((column) => column.key === "notes");
    const includeNotesRef = useRef(includeNotes);
    includeNotesRef.current = includeNotes;
    const [initialLoading, setInitialLoading] = useState(true);
    const [tableLoading, setTableLoading] = useState(true);
    const [statusSavingId, setStatusSavingId] = useState(null);
    const [leadModal, setLeadModal] = useState(defaultLeadModalState());
    const options = useMemo(() => buildCrmOptions(lookupMeta), [lookupMeta]);
    const tableFilters = useMemo(() => ({ ...filters, lead_filter: leadListFilterValue(filters) }), [filters]);
    const filterFields = useMemo(() => buildFilterFields(options), [options]);
    const statusStages = useMemo(() => buildStatusStages(lookupMeta), [lookupMeta]);
    const statusOptions = useMemo(
        () => leadStatusOptions(lookupMeta, options.status)
            .filter((option) => !FIXED_LEAD_OUTCOMES.includes(option.value)),
        [lookupMeta, options.status]
    );
    const defaultLeadStatus = summary.new_lead_status
        || statusOptions.find((option) => statusStages[option.value]?.is_default)?.value
        || statusOptions[0]?.value
        || "new";
    const summaryCards = useMemo(() => {
        const statusCards = buildStatusSummaryCards(lookupMeta);

        if (statusCards.length > 0) {
            return [ALL_LEADS_CARD, ...statusCards];
        }

        return leadSummaryCards.map((card) => card.key === "new_leads"
            ? {
                ...card,
                status: defaultLeadStatus,
                label: `${statusStages[defaultLeadStatus]?.name || display(defaultLeadStatus)} Leads`,
            }
            : card);
    }, [defaultLeadStatus, lookupMeta, statusStages]);
    const activeScopeLabel = activeLeadListLabel(filters, statusStages);
    const canCreate = can("crm-leads-create");
    const canEdit = can("crm-leads-edit");
    const canDelete = can("crm-leads-delete");
    const canView = can("crm-leads");
    const canImport = can("crm-leads-import");
    const canExport = can("crm-leads-export");
    const canOpenCustomer = can("customers") || can("crm-customers");
    const activeFilterCount = [
        filters.search,
        leadListFilterValue(filters),
        filters.source,
        filters.priority,
        filters.tag,
        filters.assigned_to,
        filters.interested_module,
        filters.follow_up_timing,
        filters.date_from || filters.date_to,
    ].filter(Boolean).length;
    const selection = useBulkSelection(rows);
    const selectedRows = useMemo(
        () => rows.filter((row) => selection.selectedIds.includes(row.id)),
        [rows, selection.selectedIds]
    );
    const editableSelectedCount = selectedRows.filter((row) => !isConvertedLead(row)).length;
    const convertedSelectedCount = selectedRows.length - editableSelectedCount;

    const updateFilters = (nextFilters) => {
        setFilters((currentFilters) => normalizeLeadListFilters(
            typeof nextFilters === "function"
                ? nextFilters({ ...currentFilters, lead_filter: leadListFilterValue(currentFilters) })
                : nextFilters,
        ));
    };

    const load = (currentPage = page, currentFilters = filters) => {
        const requestFilters = normalizeLeadListFilters(currentFilters);

        setSearchParams(searchParamsFromFilters(requestFilters, currentPage), { replace: true });
        setTableLoading(true);
        Promise.all([
            crmService.list("leads", {
                ...requestFilters,
                page: currentPage,
                ...(includeNotesRef.current ? { include_notes: 1 } : {}),
            }),
            crmService.meta(crmMetaScopes.leads),
        ])
            .then(([records, metaResponse]) => {
                const payload = records.data?.data;

                setRows(payload?.items || []);
                setMeta(payload?.meta || {});
                setSummary(payload?.summary || {});
                setLookupMeta(metaResponse.data?.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load leads"))
            .finally(() => {
                setInitialLoading(false);
                setTableLoading(false);
            });
    };

    useEffect(() => {
        load(page, filters);
    }, []);

    const loadedPageRef = useRef(page);

    useEffect(() => {
        // The first load (possibly a page restored from the URL) runs above.
        if (page === 1 || page === loadedPageRef.current) {
            loadedPageRef.current = page;
            return;
        }

        loadedPageRef.current = page;
        load(page);
    }, [page]);

    // Turning the Notes column on fetches the notes for the rows already on screen.
    const notesLoadedRef = useRef(includeNotes);

    useEffect(() => {
        if (includeNotes && !notesLoadedRef.current) {
            load(page, filters);
        }

        notesLoadedRef.current = notesLoadedRef.current || includeNotes;
    }, [includeNotes]);

    const changePage = (nextPage) => {
        if (nextPage === page) return;

        setPage(nextPage);

        if (nextPage === 1) {
            load(1, filters);
        }
    };

    const openCreateModal = () => {
        setLeadModal({
            open: true,
            mode: "create",
            title: "Add Lead",
            buttonName: "Create",
            row: null,
            values: initialFormData(leadFormFields(options)),
            errors: {},
            loading: false,
        });
    };

    const openEditModal = (row) => {
        if (isConvertedLead(row)) {
            return;
        }

        setLeadModal({
            open: true,
            mode: "edit",
            title: "Edit Lead",
            buttonName: "Save Changes",
            row,
            values: initialFormData(leadFormFields(options, row.status), row),
            errors: {},
            loading: false,
        });
    };

    const closeLeadModal = () => {
        setLeadModal(defaultLeadModalState());
    };

    const changeLeadModalValue = (name, value) => {
        setLeadModal((current) => ({
            ...current,
            values: {
                ...current.values,
                [name]: value,
            },
            errors: { ...current.errors, [name]: undefined },
        }));
    };

    const submitLeadModal = async (event) => {
        event.preventDefault();

        const requiredErrors = leadFormFields(options, leadModal.row?.status).reduce((errors, field) => {
            if (field.required && !String(leadModal.values[field.name] || "").trim()) {
                errors[field.name] = `${field.label} is required.`;
            }

            return errors;
        }, {});

        if (Object.keys(requiredErrors).length > 0) {
            setLeadModal((current) => ({
                ...current,
                errors: { ...current.errors, ...requiredErrors },
            }));
            return;
        }

        const editing = leadModal.mode === "edit" && leadModal.row;
        const payload = normalizePayload("leads", leadModal.values);
        const duplicatePayload = editing ? { ...payload, id: leadModal.row.id } : payload;

        setLeadModal((current) => ({ ...current, loading: true, errors: {} }));

        try {
            const canContinue = await confirmDuplicateLeadIfNeeded(duplicatePayload, confirmModal);

            if (!canContinue) {
                toastNotify.info("Lead save cancelled. Review the existing matching record first.");
                return;
            }

            const response = editing
                ? await crmService.update("leads", leadModal.row.id, payload)
                : await crmService.create("leads", payload);

            if (editing) {
                const updated = response.data?.data;

                if (updated) {
                    setRows((current) => replaceOrRemoveLeadForScope(current, updated, filters));
                }
            } else {
                setPage(1);
                load(1, filters);
            }

            toastNotify.success(response.data?.message || (editing ? "Lead updated." : "Lead created."));
            closeLeadModal();
        } catch (error) {
            if (error.response?.status === 422) {
                setLeadModal((current) => ({
                    ...current,
                    errors: error.response?.data?.errors || {},
                }));
                return;
            }

            toastNotify.error(error.response?.data?.message || "Failed to save lead");
        } finally {
            setLeadModal((current) => ({ ...current, loading: false }));
        }
    };

    const remove = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Lead",
            message: "This permanently deletes the lead and its related CRM data. The linked customer and independent business records will remain.",
            type: "danger",
            confirmText: "Delete Permanently",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        try {
            const nextPage = rows.length === 1 && page > 1 ? page - 1 : page;

            await crmService.remove("leads", row.id);
            load(nextPage, filters);

            if (nextPage !== page) {
                setPage(nextPage);
            }

            toastNotify.success("Lead deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete lead");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const convertLead = (row) => {
        if (!canConvert || isConvertedLead(row) || row.status === "lost") {
            return;
        }

        openLeadConversionModal({
            lead: row,
            confirmModal,
            staffOptions: options.assigned_to,
            onConverted: () => load(page, filters),
        });
    };

    const addFollowUp = async (row) => {
        if (!can("crm-follow-ups-create") || isConvertedLead(row) || row.status === "lost") {
            return;
        }

        try {
            const response = await crmService.meta(crmMetaScopes.leadDetails);
            openLeadFollowUpForm({
                lead: row,
                options: buildCrmOptions(response.data?.data || {}),
                onChanged: () => load(page, filters),
            });
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not load the follow-up form.");
        }
    };

    const markLeadLost = (row) => {
        if (!canEdit || isConvertedLead(row) || row.status === "lost") {
            return;
        }

        openLeadLostModal({
            lead: row,
            onLost: () => load(page, filters),
        });
    };

    const openLeadCustomer = (row) => {
        if (!row.customer_id || !canOpenCustomer) {
            return;
        }

        navigate(can("customers")
            ? "/admin/customers/" + row.customer_id + "/profile"
            : "/admin/crm/customers");
    };
    const changeStatus = async (row, status) => {
        if (isConvertedLead(row) || !status || status === row.status) {
            return;
        }

        if (["converted", "won"].includes(status)) {
            convertLead(row);
            return;
        }

        if (status === "lost") {
            markLeadLost(row);
            return;
        }

        const statusLabel = statusOptions.find((option) => option.value === status)?.label || display(status);
        const reopening = row.status === "lost";
        const confirmed = await confirmModal.configAlertModal({
            title: reopening ? "Reopen Lead?" : "Change Lead Status?",
            message: reopening
                ? "Move " + display(row.name) + " from Lost to " + statusLabel + "? The previous lost reason will be cleared."
                : "Change " + display(row.name) + " to " + statusLabel + "?",
            type: "warning",
            confirmText: reopening ? "Reopen Lead" : "Change Status",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        setStatusSavingId(row.id);

        try {
            const response = await crmService.update("leads", row.id, { status });
            const updated = response.data?.data || {};
            const nextLead = { ...row, ...updated, status };

            setRows((current) => replaceOrRemoveLeadForScope(current, nextLead, filters));
            setSummary((current) => updateLeadSummaryForStatus(current, row.status, status, row.converted_at, defaultLeadStatus));
            load(page, filters);
            toastNotify.success(response.data?.message || "Lead status updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update lead status");
        } finally {
            setStatusSavingId(null);
            confirmModal.handleAlertClose();
        }
    };
    const submitSearch = (nextFilters = filters) => {
        const requestFilters = normalizeLeadListFilters(nextFilters);

        if (page !== 1) {
            setPage(1);
        }

        load(1, requestFilters);
    };

    const changePerPage = (nextPerPage) => {
        const nextFilters = { ...filters, per_page: Number(nextPerPage) };

        setFilters(nextFilters);

        if (page !== 1) {
            setPage(1);
        }

        load(1, nextFilters);
    };

    const changeLeadSummaryFilter = (card) => {
        const nextFilters = {
            ...defaultFilters(),
            per_page: filters.per_page,
            follow_up_timing: card.followUpTiming || '',
            lead_scope: card.scope,
            status: card.status || "",
        };

        setFilters(nextFilters);

        if (page !== 1) {
            setPage(1);
        }

        load(1, nextFilters);
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await crmService.bulkLeadAction(action.key, selectedIds, values);
            if (action.key === "schedule_follow_up") {
                setScheduleResult(response.data?.data || null);
            }
            const message = response.data?.message || `${selectedIds.length} leads updated.`;
            if (action.key === "schedule_follow_up" && !response.data?.data?.processed_count) {
                toastNotify.info(message);
            } else {
                toastNotify.success(message);
            }
            load(page, filters);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk lead action failed.");
            throw error;
        }
    };

    const bulkActions = [
        canEdit ? {
            key: "change_status",
            label: "Change status",
            icon: RefreshCw,
            fields: [{ name: "status", label: "Status", type: "select", required: true, options: statusOptions.filter((option) => !["converted", "won", "lost"].includes(option.value)) }],
            confirm: () => `Move ${editableSelectedCount} selected leads to one pipeline status.${convertedSelectedCount ? ` ${convertedSelectedCount} converted ${convertedSelectedCount === 1 ? "lead" : "leads"} will be skipped.` : ""} Won, lost, and conversion remain individual decisions.`,
            confirmLabel: "Update leads",
            disabled: () => editableSelectedCount === 0,
            disabledReason: "Converted leads are read-only.",
            handler: runBulkAction,
        } : null,
        canEdit ? {
            key: "assign",
            label: "Assign",
            icon: UserCheck,
            fields: [{ name: "assigned_to", label: "Assign to", type: "staff-select", required: true, options: toOptions(options.assigned_to || []) }],
            confirm: () => `Assign ${editableSelectedCount} selected leads to one staff member.${convertedSelectedCount ? ` ${convertedSelectedCount} converted ${convertedSelectedCount === 1 ? "lead" : "leads"} will be skipped.` : ""}`,
            confirmLabel: "Assign leads",
            disabled: () => editableSelectedCount === 0,
            disabledReason: "Converted leads are read-only.",
            handler: runBulkAction,
        } : null,
        can("crm-follow-ups-create") ? {
            key: "schedule_follow_up",
            label: "Schedule Follow-up",
            icon: CalendarPlus,
            fields: [
                { name: "follow_up_type", label: "Contact Method", type: "select", required: true, options: toOptions(options.follow_up_type || []) },
                { name: "follow_up_at", label: "Follow-up Time", type: "datetime-local", required: true },
                { name: "assigned_to", label: "Assigned To", type: "staff-select", required: true, defaultValue: user?.id || "", options: toOptions((options.assigned_to || []).filter((staff) => user?.is_super_admin || Number(staff.value) === Number(user?.id))) },
                { name: "description", label: "Purpose", type: "textarea", required: true, placeholder: "e.g. Discuss requirements" },
                { name: "send_reminder", label: "Send reminder using CRM defaults", type: "checkbox", defaultValue: options.crm_settings?.notifications?.follow_up_reminders_enabled !== false },
            ],
            confirm: "Schedule the same follow-up for selected open leads. Leads with an ongoing follow-up and closed leads will be skipped.",
            confirmLabel: "Schedule Follow-ups",
            disabled: () => tableLoading || !selectedRows.some((lead) => !isConvertedLead(lead) && !FIXED_LEAD_OUTCOMES.includes(lead.status)),
            disabledReason: "Select an open lead to schedule a follow-up.",
            handler: runBulkAction,
        } : null,
        canDelete ? {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            dialogTitle: "Permanently delete selected leads?",
            confirm: (count) => `Permanently delete ${count} selected lead${count === 1 ? "" : "s"} and their related CRM data? Linked customers will remain.`,
            confirmLabel: "Delete permanently",
            handler: runBulkAction,
        } : null,
    ].filter(Boolean);

    const columns = [
        { label: <Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} disabled={tableLoading || rows.length === 0} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all leads on this page" title="Select all leads on this page" />, width: "36px", minWidth: "36px", className: "w-9 min-w-9 max-w-9 !overflow-visible px-2 text-center !text-clip" },
        ...visibleColumns.map((column) => ({ label: column.label, minWidth: column.minWidth })),
        { label: "Actions", width: "140px", className: "text-right" },
    ];

    const changeColumnPrefs = (prefs) => {
        setColumnPrefs(prefs);
        storeLeadColumnPrefs(prefs);
    };

    return (
        <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between mb-2">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Leads</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Manage lead records, follow-up timing, assignment, and pipeline progress.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {canImport || canExport ? <ImportExportActions
                        adapter={LEAD_IMPORT_EXPORT_ADAPTER}
                        canImport={canImport}
                        canExport={canExport}
                        onImported={() => {
                            selection.clearSelection();
                            load(1, filters);
                        }}
                        exportContext={{
                            filters: tableFilters,
                            filterFields,
                            activeFilterCount,
                            filteredCount: Number(meta?.total || 0),
                            totalCount: Number(summary?.all_leads || 0),
                            selectedIds: selection.selectedIds,
                        }}
                    /> : null}
                    {canCreate ? <Button type="button" title="Add Lead" onClick={openCreateModal}>
                        <Plus />
                        Add Lead
                    </Button> : null}
                </div>
            </div>

            <div className={`mb-4 grid grid-cols-2 gap-3 ${summaryGridColumns(summaryCards.length)}`}>
                {summaryCards.map((card) => (
                    <LeadSummaryCard
                        key={card.key}
                        card={card}
                        value={card.countKey ? summary.status_counts?.[card.countKey] : summary[card.key]}
                        loading={initialLoading}
                        active={isLeadSummaryCardActive(card, filters)}
                        onClick={() => changeLeadSummaryFilter(card)}
                    />
                ))}
            </div>

            {scheduleResult ? <div role="status" className="mb-4 rounded-lg border common-border-color bg-white p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                    <p>{scheduleResult.processed_count} follow-ups scheduled. {scheduleResult.skipped_count} leads skipped.</p>
                    <button type="button" title="Dismiss scheduling result" aria-label="Dismiss scheduling result" className="shrink-0 rounded p-1 hover:bg-muted" onClick={() => setScheduleResult(null)}><X className="size-4" /></button>
                </div>
                {scheduleResult.skipped?.length > 0 ? <details className="mt-2">
                    <summary className="cursor-pointer font-medium">Skipped leads</summary>
                    <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-muted-foreground">{scheduleResult.skipped.map((lead) => <li key={lead.id}>{lead.name} — {lead.reason}</li>)}</ul>
                </details> : null}
                {scheduleResult.unavailable_count > 0 ? <p className="mt-2 text-muted-foreground">{scheduleResult.unavailable_count} leads are unavailable or outside your access.</p> : null}
            </div> : null}

            <div className="relative z-20"><DataTableFilters
                variant="dropdown"
                title={(
                    <div className="flex flex-wrap items-center gap-2">
                        <LeadViewToggle active="list" />
                    </div>
                )}
                fields={filterFields}
                filters={tableFilters}
                setFilters={updateFilters}
                manual={false}
                onSearch={submitSearch}
                debounceMs={500}
                toolbarActions={(
                    <LeadColumnPicker
                        columns={availableColumns}
                        order={columnPrefs.order}
                        visibleKeys={columnPrefs.visible}
                        onChange={changeColumnPrefs}
                        onReset={() => changeColumnPrefs(defaultLeadColumnPrefs())}
                    />
                )}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="lead" entityNamePlural="leads" floating />
            </div>

            <DataTable
                columns={columns}
                data={rows}
                loading={tableLoading}
                tableClassName="min-w-full table-fixed"
                renderRow={(row) => (
                        <LeadRow
                            key={row.id}
                            row={row}
                            visibleColumns={visibleColumns}
                            serviceOptions={options.interested_module}
                            tagOptions={options.tags}
                            statusStages={statusStages}
                        statusOptions={statusOptions}
                        statusSaving={statusSavingId === row.id}
                        selected={selection.isSelected(row.id)}
                        onSelect={(checked) => selection.toggleOne(row.id, checked)}
                        onOpen={(lead) => navigate(`/admin/crm/leads/${lead.id}`, {
                            state: { backTo: location.pathname + location.search },
                        })}
                        onEdit={openEditModal}
                        onDelete={remove}
                        onStatusChange={changeStatus}
                        onConvert={convertLead}
                        onAddFollowUp={addFollowUp}
                        onMarkLost={markLeadLost}
                        onReopen={(lead) => changeStatus(lead, "new")}
                        onOpenCustomer={openLeadCustomer}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        canConvert={canConvert}
                        canAddFollowUp={can("crm-follow-ups-create")}
                        canOpenCustomer={canOpenCustomer}
                    />
                )}
                notFoundMessage={`No ${activeScopeLabel} leads found.`}
            />

            <DataTablePagination
                meta={meta}
                page={page}
                setPage={changePage}
                loading={tableLoading}
                perPage={filters.per_page}
                onPerPageChange={changePerPage}
                className="-mt-4 rounded-b border border-t-0 bg-white"
            />


            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
            <LeadFormModal
                modal={leadModal}
                fields={leadFormFields(options, leadModal.row?.status)}
                alertOpen={confirmModal.alertModalContent.open}
                canViewLead={canView}
                canViewCustomer={canOpenCustomer}
                onClose={closeLeadModal}
                onChange={changeLeadModalValue}
                onSubmit={submitLeadModal}
            />
        </>
    );
}

const leadSummaryCards = [
    {
        key: "total_leads",
        scope: "active",
        label: "Open Leads",
        description: "All leads still in progress",
        icon: UserRoundPlus,
        tone: "border-indigo-100 bg-indigo-50 text-indigo-700",
    },
    {
        key: "new_leads",
        scope: "active",
        status: "new",
        label: "New Leads",
        description: "Just came in, contact them first",
        icon: TrendingUp,
        tone: "border-emerald-100 bg-emerald-50 text-emerald-700",
    },
    {
        key: "today_follow_up_leads",
        scope: "active",
        followUpTiming: "today",
        label: "Follow-up Today",
        description: "Leads to contact today",
        icon: AlarmClock,
        tone: "border-blue-100 bg-blue-50 text-blue-700",
    },
    {
        key: "overdue_follow_up_leads",
        scope: "active",
        followUpTiming: "overdue",
        label: "Follow-up Overdue",
        description: "Leads past their planned date",
        icon: AlertTriangle,
        tone: "border-amber-100 bg-amber-50 text-amber-700",
    },
    {
        key: "no_follow_up_leads",
        scope: "active",
        followUpTiming: "no_follow_up",
        label: "No Follow-up",
        description: "No next step planned yet",
        icon: CircleSlash2,
        tone: "border-rose-100 bg-rose-50 text-rose-700",
    },
    {
        key: "not_contacted_leads",
        scope: "active",
        followUpTiming: "not_contacted",
        label: "No Contact — 7 Days",
        description: "Not contacted for 7 days or more",
        icon: AlarmClock,
        tone: "border-orange-100 bg-orange-50 text-orange-700",
    },
];

// Every column the Leads table can show. `type` drives how plain value columns are formatted;
// the first seven are the original table and stay the default selection.
const LEAD_TABLE_COLUMNS = [
    { key: "customer", label: "Customer Info", minWidth: "180px" },
    { key: "source", label: "Source", minWidth: "100px" },
    { key: "tags", label: "Tags", minWidth: "160px" },
    { key: "priority", label: "Priority", minWidth: "100px" },
    { key: "assigned_to", label: "Assigned To", minWidth: "120px" },
    { key: "status", label: "Status", minWidth: "160px" },
    { key: "created_at", label: "Created At", minWidth: "150px", type: "datetime" },
    { key: "lead_code", label: "Lead Code", minWidth: "120px" },
    { key: "email", label: "Email", minWidth: "180px" },
    { key: "phone", label: "Phone", minWidth: "130px", type: "phone" },
    { key: "whatsapp_number", label: "WhatsApp", minWidth: "130px" },
    { key: "company_name", label: "Company", minWidth: "150px" },
    { key: "country", label: "Country", minWidth: "110px" },
    { key: "city", label: "City", minWidth: "110px" },
    { key: "interested_module", label: "Interested Service", minWidth: "160px", type: "services" },
    { key: "estimated_deal_value", label: "Estimated Value", minWidth: "120px", type: "number" },
    { key: "quality_rating", label: "Quality", minWidth: "100px", type: "label" },
    { key: "lead_score", label: "Lead Score", minWidth: "100px" },
    { key: "follow_up_at", label: "Next Follow-up", minWidth: "150px", type: "datetime" },
    { key: "last_contacted_at", label: "Last Contacted", minWidth: "150px", type: "datetime" },
    { key: "expected_closing_date", label: "Expected Closing", minWidth: "130px", type: "date" },
    { key: "updated_at", label: "Updated At", minWidth: "150px", type: "datetime" },
    { key: "notes", label: "Notes", minWidth: "240px", permission: "crm-notes" },
];
const DEFAULT_LEAD_COLUMN_KEYS = ["customer", "source", "tags", "priority", "assigned_to", "status", "created_at"];
const LEAD_COLUMNS_STORAGE_KEY = "crm.leads.visible-columns";

function defaultLeadColumnPrefs() {
    return {
        order: LEAD_TABLE_COLUMNS.map((column) => column.key),
        visible: DEFAULT_LEAD_COLUMN_KEYS,
    };
}

// Saved as { order, visible }. Older saves were a plain array of visible keys.
function readLeadColumnPrefs() {
    try {
        const stored = JSON.parse(window.localStorage.getItem(LEAD_COLUMNS_STORAGE_KEY) || "null");
        const allKeys = LEAD_TABLE_COLUMNS.map((column) => column.key);
        const known = (keys) => (Array.isArray(keys) ? keys.filter((key) => allKeys.includes(key)) : []);
        const visible = known(Array.isArray(stored) ? stored : stored?.visible);
        const savedOrder = known(Array.isArray(stored) ? stored : stored?.order);
        // New columns added in later versions are appended after the saved order.
        const order = [...savedOrder, ...allKeys.filter((key) => !savedOrder.includes(key))];

        return visible.length ? { order, visible } : defaultLeadColumnPrefs();
    } catch {
        return defaultLeadColumnPrefs();
    }
}

function storeLeadColumnPrefs(prefs) {
    try {
        window.localStorage.setItem(LEAD_COLUMNS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
        // Column choice is a convenience; the table still works without storage.
    }
}

function leadColumnValue(column, row, context = {}) {
    const value = row[column.key];

    if (value === null || value === undefined || value === "") {
        return "-";
    }

    switch (column.type) {
        case "services":
            return interestedServiceLabel(value, context.serviceOptions) || "-";
        case "datetime":
            return formatDateTime(value);
        case "date":
            return formatDate(value);
        case "number":
            return new Intl.NumberFormat().format(Number(value || 0));
        case "label":
            return formatLabel(value);
        case "phone":
            return display(cleanLeadPhone(value));
        default:
            return display(value);
    }
}

// Always the first card when status cards are configured; clicking it clears the status filter.
const ALL_LEADS_CARD = {
    key: "all_leads",
    scope: "all",
    status: "",
    label: "All Leads",
    description: "Every lead in every status",
    icon: UserRoundPlus,
    tone: "border-indigo-100 bg-indigo-50 text-indigo-700",
};

// Cards for the pipeline stages marked "Leads page card" in CRM Settings > Lead Pipeline.
function buildStatusSummaryCards(meta) {
    return (meta.pipeline_stages?.lead || [])
        .filter((stage) => stage.show_in_summary)
        .map((stage) => ({
            key: `status:${stage.key}`,
            countKey: stage.key,
            scope: "all",
            status: stage.key,
            label: `${stage.name} Leads`,
            description: `Leads currently in ${stage.name}`,
            icon: stage.is_lost ? CircleSlash2 : stage.is_won ? UserCheck : CircleDot,
            color: stage.color || "#2563eb",
        }));
}

// Up to six cards share a row on wide screens; more wrap onto the next row.
function summaryGridColumns(count) {
    return {
        1: "lg:grid-cols-1",
        2: "lg:grid-cols-2",
        3: "lg:grid-cols-3",
        4: "lg:grid-cols-4",
        5: "lg:grid-cols-3 xl:grid-cols-5",
    }[count] || "lg:grid-cols-3 xl:grid-cols-6";
}

function filtersFromSearchParams(searchParams) {
    const defaults = defaultFilters();

    return Object.keys(defaults).reduce((filters, key) => {
        const value = searchParams.get(key);

        if (value !== null) {
            filters[key] = key === "per_page" ? Number(value) || defaults.per_page : value;
        }

        return filters;
    }, { ...defaults });
}

function pageFromSearchParams(searchParams) {
    const page = Number(searchParams.get("page"));

    return Number.isInteger(page) && page > 1 ? page : 1;
}

function searchParamsFromFilters(filters, page = 1) {
    const defaults = defaultFilters();
    const params = {};

    Object.keys(defaults).forEach((key) => {
        const value = filters[key];

        if (value !== undefined && value !== null && value !== "" && String(value) !== String(defaults[key])) {
            params[key] = String(value);
        }
    });

    if (page > 1) {
        params.page = String(page);
    }

    return params;
}

const leadScopeLabels = {
    active: "open",
    converted: "converted",
    lost: "lost",
    all: "all",
};

function activeLeadListLabel(filters, statusStages = {}) {
    const workFilter = LEAD_WORK_FILTERS.find((option) => option.value === filters.follow_up_timing);
    if (workFilter) {
        return workFilter.label.toLowerCase();
    }

    if (filters.lead_scope === "active" && filters.status) {
        return String(statusStages[filters.status]?.name || display(filters.status)).toLowerCase();
    }

    return leadScopeLabels[filters.lead_scope] || leadScopeLabels.active;
}

function LeadSummaryCard({ card, value, loading, active, onClick }) {
    const Icon = card.icon;

    return (
        <button
            type="button"
            title={`Show ${card.label.toLowerCase()}`}
            aria-pressed={active}
            className={[
                "flex h-full flex-col rounded-lg border bg-white p-3 text-left shadow-sm transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:p-4",
                "hover:border-primary/30 hover:shadow",
                active ? "border-primary ring-2 ring-primary/20" : "border-slate-200",
            ].join(" ")}
            onClick={onClick}
        >
            <p className="w-full truncate text-sm font-medium leading-5 text-muted-foreground">
                {loading ? <span className="block h-5 w-24 animate-pulse rounded bg-slate-100" /> : card.label}
            </p>
            <div className="mt-2 flex w-full items-center justify-between gap-3">
                <p className="text-2xl font-semibold text-slate-950">
                    {loading ? <span className="block h-8 w-16 animate-pulse rounded bg-slate-100" /> : formatLeadCount(value)}
                </p>
                <span
                    className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-md border sm:flex ${card.tone || ""}`}
                    style={card.color ? {
                        borderColor: colorWithOpacity(card.color, 0.2),
                        backgroundColor: colorWithOpacity(card.color, 0.08),
                        color: card.color,
                    } : undefined}
                >
                    <Icon className="h-5 w-5" />
                </span>
            </div>
            <p className="mt-auto hidden truncate text-xs leading-4 text-muted-foreground sm:block">{card.description}</p>
        </button>
    );
}

function isLeadSummaryCardActive(card, filters) {
    return filters.lead_scope === card.scope
        && String(filters.status || "") === String(card.status || "")
        && String(filters.follow_up_timing || "") === String(card.followUpTiming || "");
}

function LeadFormModal({ modal, fields, alertOpen = false, canViewLead, canViewCustomer, onClose, onChange, onSubmit }) {
    const [duplicateHints, setDuplicateHints] = useState({});
    const alertCloseGuardRef = useRef(false);

    useEffect(() => {
        if (!modal.open) {
            setDuplicateHints({});
            return undefined;
        }

        let cancelled = false;
        const timer = window.setTimeout(async () => {
            const entries = await Promise.all(["email", "phone", "company_name"].map(async (fieldName) => {
                const value = modal.values[fieldName];

                if (!value) {
                    return [fieldName, null];
                }

                try {
                    const hint = await leadDuplicateFieldHint(fieldName, modal.row?.id || null)({
                        inputValues: modal.values,
                        value,
                    });

                    return [fieldName, hint || null];
                } catch (error) {
                    return [fieldName, null];
                }
            }));

            if (!cancelled) {
                setDuplicateHints(Object.fromEntries(entries));
            }
        }, 450);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [modal.open, modal.row?.id, modal.values]);

    useEffect(() => {
        if (alertOpen) {
            alertCloseGuardRef.current = true;
            return undefined;
        }

        const timer = window.setTimeout(() => {
            alertCloseGuardRef.current = false;
        }, 150);

        return () => window.clearTimeout(timer);
    }, [alertOpen]);

    const shouldKeepLeadModalOpen = () => alertOpen || alertCloseGuardRef.current;

    const handleModalClose = (open) => {
        if (!open && !shouldKeepLeadModalOpen()) {
            onClose();
        }
    };

    const primaryFieldNames = new Set(LEAD_FORM_SECTIONS.flatMap((section) => section.fields));
    const additionalFields = fields.filter((field) => !primaryFieldNames.has(field.name));
    const renderField = (field) => (
        <LeadFormField
            key={field.name}
            field={field}
            value={modal.values[field.name] ?? ""}
            error={fieldError(modal.errors[field.name])}
            hint={duplicateHints[field.name]}
            canViewLead={canViewLead}
            canViewCustomer={canViewCustomer}
            onChange={onChange}
        />
    );

    return (
        <AppModal
            openModal={modal.open}
            onClose={handleModalClose}
            title={modal.title}
            maxWidth="w-[min(768px,calc(100vw-2rem))]"
            contentProps={{
                onEscapeKeyDown: (event) => shouldKeepLeadModalOpen() && event.preventDefault(),
                onInteractOutside: (event) => shouldKeepLeadModalOpen() && event.preventDefault(),
            }}
            footer={
                <>
                    <Button type="button" className="bg-background hover:bg-accent hover:text-accent-foreground text-gray-600 cursor-pointer" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button disabled={modal.loading} type="submit" form="crm-lead-form" className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer">
                        {modal.loading ? <><Spinner /> Please wait...</> : modal.buttonName}
                    </Button>
                </>
            }
        >
            <form id="crm-lead-form" className="space-y-5" onSubmit={onSubmit} noValidate>
                {LEAD_FORM_SECTIONS.map((section) => (
                    <fieldset key={section.title} className="min-w-0 space-y-3">
                        <legend className="text-sm font-semibold text-slate-900">{section.title}</legend>
                        <p className="text-xs text-slate-500">{section.description}</p>
                        <div className="grid gap-3 md:grid-cols-2">
                            {section.fields.map((name) => fields.find((field) => field.name === name)).filter(Boolean).map(renderField)}
                        </div>
                    </fieldset>
                ))}
                {additionalFields.length ? (
                    <fieldset className="min-w-0 rounded-lg border border-slate-200 p-3">
                        <legend className="px-1 text-sm font-medium text-slate-700">
                            Additional Information (optional)
                        </legend>
                        <div className="mt-3 grid gap-3 md:grid-cols-2">{additionalFields.map(renderField)}</div>
                    </fieldset>
                ) : null}
            </form>
        </AppModal>
    );
}

function LeadFormField({ field, value, error, hint, canViewLead, canViewCustomer, onChange }) {
    const commonClass = `w-full rounded-md border p-2 text-sm ${error ? "border-red-500 bg-red-50" : "border-gray-200"}`;

    return (
        <div className={`space-y-1 ${field.colSpan === "full" ? "md:col-span-2" : ""}`}>
            <label className="text-sm">
                {field.label}
                {field.required ? <span className="text-red-500">*</span> : null}
            </label>

            {field.type === "select" ? (
                <select
                    name={field.name}
                    value={value}
                    required={field.required}
                    className={commonClass}
                    onChange={(event) => onChange(field.name, event.target.value)}
                >
                    {field.options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            ) : field.type === "country-select" ? (
                <div>
                    <input
                        type="hidden"
                        name={field.name}
                        value={value}
                        required={field.required}
                        readOnly
                    />
                    <LocationSelect
                        type="country"
                        valueMode="name"
                        value={value}
                        initialLocation={value ? { id: value, name: value } : null}
                        clearable
                        triggerClassName={error ? "border-red-500 bg-red-50" : ""}
                        onChange={(nextValue) => onChange(field.name, nextValue)}
                    />
                </div>
            ) : field.type === "staff-select" ? (
                <div>
                    <input type="hidden" name={field.name} value={value} readOnly />
                    <StaffSelect
                        value={value}
                        initialOptions={field.options || []}
                        endpoint={null}
                        remoteSearch={false}
                        placeholder="Search and select staff"
                        triggerClassName={error ? "border-red-500 bg-red-50" : "border-gray-200"}
                        onChange={(nextValue) => onChange(field.name, nextValue)}
                    />
                </div>
            ) : field.type === "multi-select" ? (
                <MultiSelectDropdown
                    name={field.name}
                    value={Array.isArray(value) ? value : []}
                    options={field.options || []}
                    placeholder={field.placeholder || "Select options"}
                    searchPlaceholder="Search services..."
                    emptyText="No services found."
                    error={error}
                    onChange={(nextValue) => onChange(field.name, nextValue)}
                />
            ) : field.type === "tags-input" ? (
                <TagsInput
                    canEdit
                    allowCreate
                    value={Array.isArray(value) ? value : []}
                    options={field.options || []}
                    className={`rounded-md border bg-white px-2 p-1 ${error ? "border-red-500 bg-red-50" : "border-gray-200"}`}
                    createButtonLabel={field.createButtonLabel || "Add tag"}
                    emptyText={field.emptyMessage || ""}
                    mode="inline"
                    placeholder={field.placeholder || "Search or create tag..."}
                    labelKey="label"
                    valueKey="value"
                    outputFormat="value"
                    onChange={(nextValue) => onChange(field.name, nextValue)}
                />
            ) : field.type === "textarea" ? (
                <textarea
                    name={field.name}
                    value={value}
                    rows={field.rows || 1}
                    required={field.required}
                    placeholder={field.placeholder}
                    className={commonClass}
                    onChange={(event) => onChange(field.name, event.target.value)}
                />
            ) : (
                <input
                    type={field.type}
                    name={field.name}
                    value={value}
                    required={field.required}
                    placeholder={field.placeholder}
                    className={commonClass}
                    onChange={(event) => onChange(field.name, event.target.value)}
                />
            )}

            {hint && !error ? (
                <DuplicateMatchHint
                    hint={hint}
                    alignRight={field.name === "phone"}
                    canViewLead={canViewLead}
                    canViewCustomer={canViewCustomer}
                />
            ) : null}

            {error ? (
                <p className="text-xs text-red-500">{error}</p>
            ) : null}
        </div>
    );
}

function DuplicateMatchHint({ hint, alignRight, canViewLead, canViewCustomer }) {
    const [open, setOpen] = useState(false);
    const popoverRef = useRef(null);
    const matches = hint.matches || [];

    useEffect(() => {
        if (!open) return undefined;

        const closeOnOutsideClick = (event) => {
            if (!popoverRef.current?.contains(event.target)) setOpen(false);
        };
        const closeOnEscape = (event) => {
            if (event.key === "Escape") setOpen(false);
        };

        document.addEventListener("pointerdown", closeOnOutsideClick);
        document.addEventListener("keydown", closeOnEscape);

        return () => {
            document.removeEventListener("pointerdown", closeOnOutsideClick);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [open]);

    return (
        <div className="text-xs leading-relaxed text-amber-600">
            {hint.message}{" "}
            <div ref={popoverRef} className="relative inline-block align-middle">
                <button
                    type="button"
                    aria-expanded={open}
                    aria-label={open ? "Hide possible matches" : "Show possible matches"}
                    className="cursor-pointer font-medium underline underline-offset-2 hover:text-amber-800"
                    onClick={() => setOpen((current) => !current)}
                >
                    {matches.length === 1 ? "View 1 match" : `View ${matches.length} matches`}
                </button>
                {open ? <div className={`absolute top-full z-50 mt-1 w-[min(22rem,calc(100vw-4rem))] max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 text-slate-700 shadow-xl ${alignRight ? "right-0" : "left-0"}`}>
                    <div className="flex items-center justify-between gap-2 px-2 py-1">
                        <p className="font-semibold text-slate-900">Possible matches</p>
                        <button
                            type="button"
                            aria-label="Close possible matches"
                            className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            onClick={() => setOpen(false)}
                        >
                            <X className="size-3.5" />
                        </button>
                    </div>
                    {matches.map((match) => {
                        const isCustomer = match.recordType === "customer";
                        const canOpen = isCustomer ? canViewCustomer : canViewLead;
                        const href = isCustomer
                            ? `/admin/customers/${match.id}/profile`
                            : `/admin/crm/leads/${match.id}`;
                        const title = match.name || match.company_name || match.email || match.phone || "Unnamed record";

                        return (
                            <div key={`${match.recordType}-${match.id}`} className="rounded-md border-b border-slate-100 px-2 py-2.5 last:border-b-0 hover:bg-slate-50">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        {canOpen ? (
                                            <a
                                                href={href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="block truncate font-semibold text-blue-700 hover:underline"
                                                title={`Open ${isCustomer ? "customer" : "lead"} ${title}`}
                                                onClick={() => setOpen(false)}
                                            >
                                                {title}
                                            </a>
                                        ) : (
                                            <span className="block truncate font-semibold text-slate-900">{title}</span>
                                        )}
                                        <div className="mt-0.5 flex flex-wrap gap-x-1 text-[11px] text-slate-500">
                                            {match.code ? <span>{match.code}</span> : null}
                                            {match.code && match.created_at ? <span aria-hidden="true">·</span> : null}
                                            {match.created_at ? <span>Created {formatDate(match.created_at)}</span> : null}
                                        </div>
                                    </div>
                                    <span className={`shrink-0 rounded px-1.5 py-0.5 font-semibold ${isCustomer ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>
                                        {isCustomer ? "Customer" : "Lead"}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div> : null}
            </div>
        </div>
    );
}

function formatLeadCount(value) {
    return new Intl.NumberFormat().format(Number(value || 0));
}

function updateLeadSummaryForStatus(summary, previousStatus, nextStatus, convertedAt = null, defaultLeadStatus = "new") {
    const next = { ...summary };

    adjustLeadSummaryCount(next, "new_leads", isNewLeadStatus(nextStatus, defaultLeadStatus) - isNewLeadStatus(previousStatus, defaultLeadStatus));
    adjustLeadSummaryCount(next, "total_leads", isActiveLeadStatus(nextStatus) - isActiveLeadStatus(previousStatus));
    adjustLeadSummaryCount(next, "active_pipeline", isActiveLeadStatus(nextStatus) - isActiveLeadStatus(previousStatus));
    adjustLeadSummaryCount(next, "lost_leads", isLostLeadStatus(nextStatus) - isLostLeadStatus(previousStatus));
    adjustLeadSummaryCount(next, "converted_leads", isConvertedLeadStatus(nextStatus, convertedAt) - isConvertedLeadStatus(previousStatus, convertedAt));

    return next;
}

function adjustLeadSummaryCount(summary, key, change) {
    if (!change) {
        return;
    }
    summary[key] = Math.max(0, Number(summary[key] || 0) + change);
}

function isNewLeadStatus(status, defaultLeadStatus = "new") {
    return status === defaultLeadStatus ? 1 : 0;
}

function isActiveLeadStatus(status) {
    return !FIXED_LEAD_OUTCOMES.includes(status) ? 1 : 0;
}

function isLostLeadStatus(status) {
    return status === "lost" ? 1 : 0;
}

function isConvertedLeadStatus(status, convertedAt = null) {
    return convertedAt || ["converted", "won"].includes(status) ? 1 : 0;
}

function isConvertedLead(lead = {}) {
    return Boolean(lead.converted_at);
}

function cleanLeadPhone(value) {
    return typeof value === "string" ? value.replace(/^\s*p\s*:\s*/i, "") : value;
}

function replaceOrRemoveLeadForScope(rows, lead, filters) {
    if (!leadMatchesFilters(lead, filters)) {
        return rows.filter((item) => item.id !== lead.id);
    }

    return rows.map((item) => item.id === lead.id ? lead : item);
}

function leadMatchesFilters(lead, filters) {
    const scope = filters.lead_scope;

    if (scope === "active") {
        return !lead.converted_at
            && !["converted", "won", "lost"].includes(lead.status)
            && leadMatchesStatusFilter(lead, filters);
    }

    if (scope === "converted") {
        return Boolean(lead.converted_at || ["converted", "won"].includes(lead.status))
            && leadMatchesStatusFilter(lead, filters);
    }

    if (scope === "lost") {
        return lead.status === "lost" && leadMatchesStatusFilter(lead, filters);
    }

    return leadMatchesStatusFilter(lead, filters);
}

function leadMatchesStatusFilter(lead, filters) {
    if (filters.status && lead.status !== filters.status) {
        return false;
    }

    if (filters.tag && !normalizeLeadTags(lead.tags).includes(String(filters.tag))) {
        return false;
    }

    return true;
}

function normalizeLeadTags(tags) {
    if (Array.isArray(tags)) {
        return tags.map(String);
    }

    if (typeof tags === "string") {
        return tags.split(",").map((tag) => tag.trim()).filter(Boolean);
    }

    return [];
}

export function leadFormFields(options = {}, currentStatus = null) {
    return [
        { name: "name", label: "Full Name", type: "text", required: true, placeholder: "Enter lead name" },
        { name: "phone", label: "Phone", type: "text", placeholder: "Enter phone number" },
        { name: "email", label: "Email", type: "email", placeholder: "Enter email address" },
        { name: "whatsapp_number", label: "WhatsApp Number", type: "text", placeholder: "Enter WhatsApp number" },
        { name: "source", label: "Source", type: "select", required: true, options: selectOptions(options.source) },
        { name: "interested_module", label: "Interested Service", type: "multi-select", options: toOptions(options.interested_module || []), placeholder: "Select one or more services" },
        { name: "status", label: "Status", type: "select", required: true, disabled: FIXED_LEAD_OUTCOMES.includes(currentStatus), options: editableLeadStatusOptions(options.status, currentStatus) },
        { name: "priority", label: "Priority", type: "select", options: selectOptions(options.priority) },
        { name: "assigned_to", label: "Assigned To", type: "staff-select", options: options.assigned_to || [] },
        { name: "tags", label: "Tags", type: "tags-input", options: selectOptions(options.tags), placeholder: "Search or create tag..." },
        { name: "description", label: "Description", type: "textarea", placeholder: "Enter description", colSpan: "full", rows: 2 },
        { name: "company_name", label: "Company Name", type: "text", placeholder: "Enter company name" },
        { name: "estimated_deal_value", label: "Estimated Lead Value", type: "number", placeholder: "Enter estimated deal value" },
        { name: "website", label: "Website", type: "url", placeholder: "https://example.com" },
        { name: "country", label: "Country", type: "country-select", valueMode: "name" },
        { name: "state", label: "State / Province / Region", type: "text", placeholder: "e.g. Dhaka" },
        { name: "city", label: "City", type: "text", placeholder: "e.g. Dhaka" },
        { name: "address", label: "Address", type: "textarea", colSpan: "full", rows: 1, placeholder: "Street address, building, floor..." },
    ];
}

function LeadRow({
    row,
    visibleColumns,
    serviceOptions,
    tagOptions,
    statusStages,
    statusOptions,
    statusSaving,
    selected,
    onSelect,
    onOpen,
    onEdit,
    onDelete,
    onStatusChange,
    onConvert,
    onAddFollowUp,
    onMarkLost,
    onReopen,
    onOpenCustomer,
    canEdit,
    canDelete,
    canConvert,
    canAddFollowUp,
    canOpenCustomer,
}) {
    const phone = cleanLeadPhone(row.phone);
    const customerTitle = [row.name || row.company_name, phone || row.email].filter(Boolean).join(" - ") || "-";
    const statusStage = statusStages[row.status] || {};
    const convertedLead = isConvertedLead(row);
    const closedLead = convertedLead || FIXED_LEAD_OUTCOMES.includes(row.status);
    const rowStatusOptions = statusOptions.some((option) => option.value === row.status)
        ? statusOptions
        : [
            { value: row.status, label: statusStage.name || display(row.status), color: statusStage.color },
            ...statusOptions,
        ];

    return (
        <DataTableRow>
            <td className="w-9 min-w-9 max-w-9 whitespace-nowrap px-2 py-3 text-center align-middle"><Checkbox checked={selected} disabled={statusSaving} onCheckedChange={(checked) => onSelect(checked === true)} aria-label="Select lead" title="Select lead" /></td>
            {visibleColumns.map((column) => {
                switch (column.key) {
                    case "customer":
                        return (
                            <DataTableCell key={column.key} title={customerTitle}>
                                <button
                                    type="button"
                                    className="max-w-full cursor-pointer text-left underline-offset-4 hover:underline"
                                    title={"View lead details for " + display(row.name || row.company_name || row.email || phone)}
                                    onClick={() => onOpen(row)}
                                >
                                    <span className="block truncate font-medium">{display(row.name || row.company_name || row.email || phone)}</span>
                                </button>
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <FollowUpContactLink kind={phone ? "phone" : "email"} value={phone || row.email} compact />
                                    <FollowUpContactLink kind="whatsapp" value={row.whatsapp_number} compact />
                                </div>
                            </DataTableCell>
                        );
                    case "source":
                        return (
                            <DataTableCell key={column.key} truncate title={row.source ? formatLabel(row.source) : "-"}>
                                <span>{row.source ? formatLabel(row.source) : "-"}</span>
                            </DataTableCell>
                        );
                    case "tags":
                        return (
                            <DataTableCell key={column.key} title={display(row.tags)}>
                                <LeadTags tags={row.tags} options={tagOptions} />
                            </DataTableCell>
                        );
                    case "priority":
                        return (
                            <DataTableCell key={column.key}>
                                <PriorityBadge value={row.priority} />
                            </DataTableCell>
                        );
                    case "assigned_to":
                        return (
                            <DataTableCell key={column.key} truncate title={row.assigned_staff?.name || display(row.assigned_to)}>
                                <CrmStaffPerformanceLink staffId={row.assigned_to} name={row.assigned_staff?.name || display(row.assigned_to)} />
                            </DataTableCell>
                        );
                    case "status":
                        return (
                            <DataTableCell key={column.key} title={statusStage.name || display(row.status)}>
                                <InlineStatusSelect
                                    value={row.status || ""}
                                    options={rowStatusOptions}
                                    loading={statusSaving}
                                    disabled={!canEdit || closedLead}
                                    radius="full"
                                    size="sm"
                                    title={closedLead ? (statusStage.name || display(row.status)) + " is managed from Actions" : "Change lead status"}
                                    onChange={(status) => onStatusChange?.(row, status)}
                                />
                            </DataTableCell>
                        );
                    case "notes":
                        return (
                            <DataTableCell key={column.key} title={row.latest_note?.note || "No notes"}>
                                <LeadLatestNote lead={row} onOpen={onOpen} />
                            </DataTableCell>
                        );
                    default: {
                        const value = leadColumnValue(column, row, { serviceOptions });

                        return (
                            <DataTableCell key={column.key} truncate title={value}>
                                {value}
                            </DataTableCell>
                        );
                    }
                }
            })}
            <DataTableCell className="max-w-none">
                <div className="flex min-w-max justify-end gap-1">
                    <TableViewButton title="View lead details" onClick={() => onOpen(row)}>
                        View
                    </TableViewButton>
                    <LeadActionDropdown
                        row={row}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onConvert={onConvert}
                        onAddFollowUp={onAddFollowUp}
                        onMarkLost={onMarkLost}
                        onReopen={onReopen}
                        onOpenCustomer={onOpenCustomer}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        canConvert={canConvert}
                        canAddFollowUp={canAddFollowUp}
                        canOpenCustomer={canOpenCustomer}
                    />
                </div>
            </DataTableCell>
        </DataTableRow>
    );
}

function LeadLatestNote({ lead, onOpen }) {
    const note = lead.latest_note;
    const moreCount = Math.max(0, Number(lead.notes_count || 0) - 1);

    if (!note) {
        return <span className="text-slate-400">-</span>;
    }

    return (
        <button
            type="button"
            title={`Open ${display(lead.name)} to see all notes`}
            className="block max-w-full cursor-pointer whitespace-normal text-left"
            onClick={() => onOpen(lead)}
        >
            <span className="line-clamp-2 break-words text-sm leading-snug text-slate-700">{note.note}</span>
            <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {[note.creator?.name, formatDateTime(note.created_at), moreCount ? `+${moreCount} more` : null].filter(Boolean).join(" · ")}
            </span>
        </button>
    );
}

function LeadActionDropdown({
    row,
    onEdit,
    onDelete,
    onConvert,
    onAddFollowUp,
    onMarkLost,
    onReopen,
    onOpenCustomer,
    canEdit,
    canDelete,
    canConvert,
    canAddFollowUp,
    canOpenCustomer,
}) {
    const convertedLead = isConvertedLead(row);
    const lostLead = row.status === "lost";
    const canEditLead = canEdit && !convertedLead;
    const items = [
        canEditLead ? {
            iconComponent: <Pencil size={16} className="text-blue-500" />,
            label: "Edit",
            onClick: () => onEdit(row),
        } : null,
        canAddFollowUp && !convertedLead && !lostLead ? {
            iconComponent: <Phone size={16} className="text-violet-600" />,
            label: "Add Follow-up",
            onClick: () => onAddFollowUp(row),
        } : null,
        canConvert && !convertedLead && !lostLead ? {
            iconComponent: <UserCheck size={16} className="text-emerald-600" />,
            label: "Convert to Customer",
            onClick: () => onConvert(row),
        } : null,
        canEdit && !convertedLead && !lostLead ? {
            iconComponent: <CircleSlash2 size={16} className="text-rose-500" />,
            label: "Mark as Lost",
            onClick: () => onMarkLost(row),
        } : null,
        canEdit && lostLead ? {
            iconComponent: <RefreshCw size={16} className="text-blue-500" />,
            label: "Reopen Lead",
            onClick: () => onReopen(row),
        } : null,
        convertedLead && row.customer_id && canOpenCustomer ? {
            iconComponent: <UserCheck size={16} className="text-emerald-600" />,
            label: "Open Customer",
            onClick: () => onOpenCustomer(row),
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
            button={<TableMoreButton title="More lead actions" />}
            position="bottom"
            width="w-[210px]"
            items={items}
        />
    );
}
function LeadTags({ tags, options = [] }) {
    const values = normalizeLeadTags(tags);
    const tagsByValue = new Map(toOptions(options).map((option) => [option.value, option]));

    if (values.length === 0) {
        return <span className="text-slate-400">-</span>;
    }

    return (
        <div className="flex min-w-0 flex-wrap gap-1">
            {values.slice(0, 3).map((tag) => {
                const option = tagsByValue.get(tag);
                const color = option?.color;

                return (
                    <Badge
                        key={tag}
                        variant="outline"
                        className={`max-w-[120px] truncate ${color ? "" : "border-slate-200 bg-slate-50 text-slate-600"}`}
                        style={color ? {
                            borderColor: colorWithOpacity(color, 0.27),
                            backgroundColor: colorWithOpacity(color, 0.07),
                            color,
                        } : undefined}
                    >
                        {option?.label || display(tag)}
                    </Badge>
                );
            })}
            {values.length > 3 ? (
                <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-500">
                    +{values.length - 3}
                </Badge>
            ) : null}
        </div>
    );
}

function colorWithOpacity(color, opacity) {
    const normalized = String(color || "").trim();

    if (/^#[0-9a-f]{6}$/i.test(normalized)) {
        const alpha = Math.round(opacity * 255).toString(16).padStart(2, "0");

        return `${normalized}${alpha}`;
    }

    if (/^#[0-9a-f]{3}$/i.test(normalized)) {
        const expanded = normalized.slice(1).split("").map((character) => character.repeat(2)).join("");
        const alpha = Math.round(opacity * 255).toString(16).padStart(2, "0");

        return `#${expanded}${alpha}`;
    }

    return "transparent";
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

function buildStatusStages(meta) {
    return (meta.pipeline_stages?.lead || []).reduce((stages, stage) => {
        stages[stage.key] = stage;
        return stages;
    }, {});
}

function leadStatusOptions(meta, fallbackOptions = []) {
    const stages = meta.pipeline_stages?.lead || [];

    if (stages.length > 0) {
        return stages.map((stage) => ({
            value: stage.key,
            label: stage.name,
            color: stage.color,
        }));
    }

    return toOptions(fallbackOptions);
}

function defaultLeadModalState() {
    return {
        open: false,
        mode: "create",
        title: "Add Lead",
        buttonName: "Create",
        row: null,
        values: {},
        errors: {},
        loading: false,
    };
}

function fieldError(error) {
    if (Array.isArray(error)) {
        return error[0];
    }

    return error;
}

function defaultFilters() {
    return {
        search: "",
        lead_scope: "all",
        status: "",
        source: "",
        priority: "",
        tag: "",
        assigned_to: "",
        interested_module: "",
        follow_up_timing: "",
        date_from: "",
        date_to: "",
        per_page: 15,
    };
}

function buildFilterFields(options) {
    const stages = toOptions(options.status || []);

    return [
        {
            name: "search",
            type: "text",
            placeholder: "Search lead code, name, company, email, or phone...",
            showInToolbar: true,
        },
        {
            name: "lead_filter",
            type: "select",
            placeholder: "All Leads",
            showInToolbar: true,
            options: [
                { value: "active", label: "Open Leads" },
                ...stages
                    .filter((option) => !FIXED_LEAD_OUTCOMES.includes(option.value))
                    .map((option) => ({ ...option, value: `stage:${option.value}` })),
                { value: "converted", label: stages.find((option) => option.value === "converted")?.label || "Converted" },
                { value: "lost", label: stages.find((option) => option.value === "lost")?.label || "Lost" },
            ],
        },
        {
            name: "source",
            type: "select",
            placeholder: "All Sources",
            options: toOptions(options.source || []),
        },

        {
            name: "follow_up_timing",
            type: "select",
            placeholder: "Work Queue",
            options: LEAD_WORK_FILTERS,
            showInToolbar: true,
        },
        {
            name: "priority",
            type: "select",
            placeholder: "All Priorities",
            options: toOptions(options.priority || []),
        },
        {
            name: "tag",
            type: "select",
            placeholder: "All Tags",
            options: toOptions(options.tags || []),
        },
        {
            name: "assigned_to",
            type: "select",
            placeholder: "All Staff",
            options: toOptions(options.assigned_to || []),
        },
        {
            name: "interested_module",
            type: "select",
            placeholder: "All Services",
            options: toOptions(options.interested_module || []),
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

function editableLeadStatusOptions(values = [], currentStatus = null) {
    return selectOptions(values).filter((option) =>
        !FIXED_LEAD_OUTCOMES.includes(option.value) || option.value === currentStatus
    );
}
function selectOptions(values = []) {
    return [{ value: "", label: "Select" }, ...toOptions(values)];
}
