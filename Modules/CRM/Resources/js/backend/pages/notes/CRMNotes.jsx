import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { buildCrmOptions, initialFormData, normalizePayload } from "../../utils/crmFormHelpers";
import { display, toOptions } from "../../utils/crmFormatters";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { crmActivityFilterFields } from "../../utils/crmActivityFilters";

const ENTITY = "notes";

export default function CRMNotes() {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [lookupMeta, setLookupMeta] = useState({});
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters());
    const [loading, setLoading] = useState(true);

    const options = useMemo(() => pageOptions(lookupMeta), [lookupMeta]);
    const filterFields = useMemo(() => buildFilterFields(options, filters.related_entity), [options, filters.related_entity]);
    const canCreate = can("crm-notes-create");
    const canEdit = can("crm-notes-edit");
    const canDelete = can("crm-notes-delete");
    const selection = useBulkSelection(rows);

    const deleteSelected = async ({ selectedIds }) => {
        let deletedCount = 0;
        let failedCount = 0;

        for (const id of selectedIds) {
            try {
                await crmService.remove(ENTITY, id);
                deletedCount++;
            } catch {
                failedCount++;
            }
        }

        if (deletedCount) {
            const nextPage = deletedCount === rows.length && page > 1 ? page - 1 : page;
            if (nextPage === page) load(page, filters);
            else setPage(nextPage);
            toastNotify.success(`${deletedCount} note${deletedCount === 1 ? "" : "s"} deleted.`);
        }

        if (failedCount) {
            toastNotify.error(`${failedCount} note${failedCount === 1 ? "" : "s"} could not be deleted.`);
            throw new Error("Bulk note deletion failed.");
        }
    };

    const load = (currentPage = page, currentFilters = filters) => {
        setLoading(true);
        Promise.all([crmService.list(ENTITY, { ...currentFilters, page: currentPage }), crmService.meta(crmMetaScopes.crmActivity)])
            .then(([records, metaResponse]) => {
                const payload = records.data?.data;
                setRows(payload?.items || []);
                setMeta(payload?.meta || {});
                setLookupMeta(metaResponse.data?.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load notes"))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load(page, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    const openCreateModal = () => openNoteModal();
    const openEditModal = (row) => openNoteModal(row);

    const openNoteModal = (row = null) => {
        const editing = Boolean(row);
        const fields = noteFields(options);

        openFormModal({
            mode: editing ? "edit" : "create",
            title: editing ? "Edit Note" : "Add Note",
            buttonName: editing ? "Save Changes" : "Create",
            maxWidth: "sm:min-w-[480px] sm:max-w-[480px]",
            formColumns: 2,
            initialData: initialRelatedData(fields, row || {}),
            fields,
            onSubmit: async ({ inputValues }) => {
                const response = editing
                    ? await crmService.update(ENTITY, row.id, normalizeRelatedPayload(ENTITY, inputValues))
                    : await crmService.create(ENTITY, normalizeRelatedPayload(ENTITY, inputValues));
                const saved = response.data?.data;

                if (editing) {
                    setRows((current) => current.map((item) => item.id === row.id ? (saved || item) : item));
                } else {
                    setPage(1);
                    load(1, filters);
                }

                toastNotify.success(response.data?.message || `Note ${editing ? "updated" : "created"}.`);
                return response;
            },
        });
    };

    const remove = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Note",
            message: "This CRM note will be deleted.",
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
            toastNotify.success("Note deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete note");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const submitSearch = (nextFilters = filters) => page === 1 ? load(1, nextFilters) : setPage(1);
    const changePerPage = (perPage) => {
        const nextFilters = { ...filters, per_page: Number(perPage) };
        setFilters(nextFilters);
        page === 1 ? load(1, nextFilters) : setPage(1);
    };

    const rowStart = ((meta?.current_page || page) - 1) * Number(filters.per_page) + 1;
    const handleFilterChange = (name) => {
        if (name === "related_entity") setFilters((current) => ({ ...current, related_id: "" }));
    };

    return (
        <>
            <div className="space-y-4">
                <PageHeader canCreate={canCreate} onCreate={openCreateModal} />
                <div className="relative">
                    <DataTableFilters title="Note List" variant="dropdown" fields={filterFields} filters={filters} setFilters={setFilters} manual={false} onChange={handleFilterChange} onSearch={submitSearch} debounceMs={500} />
                    {canDelete ? <BulkActions actions={[{
                        key: "delete",
                        label: "Delete",
                        icon: Trash2,
                        variant: "danger",
                        dialogTitle: "Delete selected notes?",
                        confirm: (count) => `Delete ${count} selected note${count === 1 ? "" : "s"}?`,
                        confirmLabel: "Delete Notes",
                        disabled: () => loading,
                        disabledReason: "Notes are loading.",
                        handler: deleteSelected,
                    }]} selectedIds={selection.selectedIds} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="note" entityNamePlural="notes" floating /> : null}
                </div>
                <DataTable columns={columns()} data={rows} loading={loading} selection={canDelete ? { ...selection, disabled: loading, entityName: "note", selectAllLabel: "Select all notes on this page" } : undefined} tableClassName="min-w-full table-fixed" renderRow={(row, index) => (
                    <DataTableRow key={row.id}>
                        <DataTableCell className="text-slate-400">{rowStart + index}</DataTableCell>
                        <DataTableCell truncate title={relatedLabel(row)}>{relatedLabel(row)}</DataTableCell>
                        <DataTableCell truncate title={display(row.note)}>{display(row.note)}</DataTableCell>
                        <DataTableCell truncate title={display(row.creator?.name)}>{display(row.creator?.name)}</DataTableCell>
                        <DataTableCell truncate title={formatDateTime(row.created_at)}>{formatDateTime(row.created_at)}</DataTableCell>
                        <DataTableCell>
                            <div className="flex justify-end gap-1">
                                {canEdit ? <TableEditButton title="Edit note" onClick={() => openEditModal(row)}>Edit</TableEditButton> : null}
                                {canDelete ? <TableDeleteButton title="Delete note" onClick={() => remove(row)}>Delete</TableDeleteButton> : null}
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )} notFoundMessage="No CRM notes found." />
                <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={changePerPage} className="-mt-4 rounded-b border border-t-0 bg-white" />
            </div>
            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
        </>
    );
}

function noteFields(options) {
    return [
        { name: "related_entity", label: "Related To Type", type: "select", required: true, options: relatedEntityOptions(), colSpan: "full" },
        relatedRecordField("related_lead_id", "lead", "Select Lead"),
        relatedRecordField("related_customer_id", "customer", "Select Customer"),
        { name: "note", label: "Note", type: "textarea", required: true, rows:3, placeholder: "Enter note", colSpan: "full" },
    ];
}

function buildFilterFields(options, relatedEntity) {
    return [
        { name: "search", type: "text", placeholder: "Search notes...", showInToolbar: true },
        ...crmActivityFilterFields({ staffOptions: options.assigned_to, authorField: "created_by", authorLabel: "Author", dateLabel: "Created Date", relatedEntity }),
    ];
}

function columns() {
    return [
        { label: "#", width: "60px" },
        { label: "Related Record", minWidth: "220px" },
        { label: "Note", minWidth: "320px" },
        { label: "Author", minWidth: "160px" },
        { label: "Created At", minWidth: "180px" },
        { label: "Actions", className: "text-right" },
    ];
}

function PageHeader({ canCreate, onCreate }) {
    return (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
                <h1 className="text-2xl font-semibold text-foreground">CRM Notes</h1>
                <p className="mt-1 text-sm text-muted-foreground">Keep internal notes connected to leads and customers.</p>
            </div>
            <div className="flex flex-wrap gap-2">
                {canCreate ? <Button type="button" title="Add Note" onClick={onCreate}><Plus />Add Note</Button> : null}
            </div>
        </div>
    );
}

function pageOptions(meta) {
    return {
        ...buildCrmOptions(meta),
    };
}

function defaultFilters() {
    return { search: "", created_by: "", date_from: "", date_to: "", related_entity: "", related_id: "", per_page: 15 };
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
    const relatedEntity = inferRelatedEntity(row) || "lead";
    values.related_entity = relatedEntity;
    values.related_lead_id = relatedEntity === "lead" ? idValue(row.related_id) : "";
    values.related_customer_id = relatedEntity === "customer" ? idValue(row.related_id) : "";
    return values;
}

function normalizeRelatedPayload(entity, inputValues) {
    const values = { is_private: false, is_pinned: false, ...inputValues };
    if (values.related_entity) {
        values.related_id = values[`related_${values.related_entity}_id`];
    }
    delete values.related_lead_id;
    delete values.related_customer_id;
    return normalizePayload(entity, values);
}

function relatedLabel(row) {
    const entity = inferRelatedEntity(row);
    const related = row.related || {};
    const code = entity === "customer" ? related.customer_code : related.lead_code;
    const name = related.name || related.company_name || related.subject;

    return [code, name].filter(Boolean).join(" - ")
        || [display(entity || row.related_type), row.related_id ? `#${row.related_id}` : ""].filter(Boolean).join(" ");
}

function inferRelatedEntity(row = {}) {
    const relatedType = String(row.related_type || "").toLowerCase();
    if (relatedType.includes("lead")) return "lead";
    if (relatedType.includes("customer")) return "customer";
    return "";
}

function idValue(value) {
    return value === undefined || value === null ? "" : String(value);
}
