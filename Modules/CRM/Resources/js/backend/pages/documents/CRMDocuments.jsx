import { useEffect, useMemo, useState } from "react";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import AttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import FileViewerModal from "@backend/components/media/file/FileViewerModal";
import MediaFileUploader from "@backend/components/media/file/MediaFileUploader";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { TableMoreButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";
import { CrmOptionBadge } from "../../components/common/CrmBadges";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { buildCrmOptions, normalizePayload } from "../../utils/crmFormHelpers";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { display, formatSize, toOptions } from "../../utils/crmFormatters";
import { crmActivityFilterFields } from "../../utils/crmActivityFilters";

const ENTITY = "documents";

export default function CRMDocuments() {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [lookupMeta, setLookupMeta] = useState({});
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters());
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState({ open: false, row: null, saving: false, progress: null });
    const [preview, setPreview] = useState({ open: false, document: null });

    const options = useMemo(() => pageOptions(lookupMeta), [lookupMeta]);
    const filterFields = useMemo(() => buildFilterFields(options, filters.related_entity), [options, filters.related_entity]);
    const canCreate = can("crm-documents-create");
    const canEdit = can("crm-documents-edit");
    const canDelete = can("crm-documents-delete");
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
            toastNotify.success(`${deletedCount} document${deletedCount === 1 ? "" : "s"} deleted.`);
        }

        if (failedCount) {
            toastNotify.error(`${failedCount} document${failedCount === 1 ? "" : "s"} could not be deleted.`);
            throw new Error("Bulk document deletion failed.");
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
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load documents"))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load(page, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    const openCreateModal = () => setModal({ open: true, row: null, saving: false, progress: null });
    const openEditModal = (row) => setModal({ open: true, row, saving: false, progress: null });
    const closeModal = () => setModal({ open: false, row: null, saving: false, progress: null });

    const saveDocument = async (values) => {
        const editing = Boolean(modal.row?.id);
        const files = values.files || [];

        if (!editing && files.length === 0) {
            toastNotify.error("Please select at least one document file.");
            return;
        }

        const total = editing ? 1 : files.length;

        setModal((current) => ({
            ...current,
            saving: true,
            progress: {
                completed: 0,
                fileName: files[0]?.name || "",
                label: editing ? "Saving document..." : "Preparing upload...",
                total,
            },
        }));

        try {
            if (editing) {
                setModal((current) => ({
                    ...current,
                    progress: {
                        completed: 0,
                        fileName: files[0]?.name || modal.row?.original_name || "",
                        label: files[0] ? "Uploading replacement file..." : "Saving document details...",
                        total: 1,
                    },
                }));

                const payload = documentPayload({
                    document_type: values.document_type,
                    original_name: values.original_name,
                    related_entity: values.related_entity,
                    related_id: values.related_id,
                    ...(files[0] ? { file: files[0].file } : {}),
                });
                const response = await crmService.update(ENTITY, modal.row.id, payload);
                const saved = response.data?.data;

                setRows((current) => current.map((item) => item.id === modal.row.id ? (saved || item) : item));
                setModal((current) => ({
                    ...current,
                    progress: { ...(current.progress || {}), completed: 1, label: "Document saved.", total: 1 },
                }));
            } else {
                for (const [index, item] of files.entries()) {
                    setModal((current) => ({
                        ...current,
                        progress: {
                            completed: index,
                            fileName: item.name,
                            label: `Uploading document ${index + 1} of ${files.length}...`,
                            total: files.length,
                        },
                    }));

                    await crmService.create(ENTITY, documentPayload({
                        document_type: values.document_type,
                        original_name: files.length === 1 ? values.original_name : "",
                        related_entity: values.related_entity,
                        related_id: values.related_id,
                        file: item.file,
                    }));

                    setModal((current) => ({
                        ...current,
                        progress: {
                            completed: index + 1,
                            fileName: item.name,
                            label: `Uploaded document ${index + 1} of ${files.length}.`,
                            total: files.length,
                        },
                    }));
                }

                setPage(1);
                load(1, filters);
            }

            toastNotify.success(editing ? "Document updated." : `${files.length} document${files.length === 1 ? "" : "s"} uploaded.`);
            closeModal();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save document.");
        } finally {
            setModal((current) => ({ ...current, saving: false, progress: null }));
        }
    };

    const remove = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Document",
            message: "This document will be deleted from CRM.",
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
            toastNotify.success("Document deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete document");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const submitSearch = (nextFilters = filters) => {
        if (page !== 1) {
            setPage(1);
        } else {
            load(1, nextFilters);
        }
    };

    const changePerPage = (perPage) => {
        const nextFilters = { ...filters, per_page: Number(perPage) };
        setFilters(nextFilters);
        if (page !== 1) {
            setPage(1);
        } else {
            load(1, nextFilters);
        }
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
                    <DataTableFilters title="Document List" variant="dropdown" fields={filterFields} filters={filters} setFilters={setFilters} manual={false} onChange={handleFilterChange} onSearch={submitSearch} debounceMs={500} />
                    {canDelete ? <BulkActions actions={[{
                        key: "delete",
                        label: "Delete",
                        icon: Trash2,
                        variant: "danger",
                        dialogTitle: "Delete selected documents?",
                        confirm: (count) => `Delete ${count} selected document${count === 1 ? "" : "s"}?`,
                        confirmLabel: "Delete Documents",
                        disabled: () => loading,
                        disabledReason: "Documents are loading.",
                        handler: deleteSelected,
                    }]} selectedIds={selection.selectedIds} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="document" entityNamePlural="documents" floating /> : null}
                </div>
                <DataTable columns={columns()} data={rows} loading={loading} selection={canDelete ? { ...selection, disabled: loading, entityName: "document", selectAllLabel: "Select all documents on this page" } : undefined} tableClassName="min-w-full table-fixed" renderRow={(row, index) => (
                    <DocumentRow
                        key={row.id}
                        canDelete={canDelete}
                        canEdit={canEdit}
                        lookupMeta={lookupMeta}
                        onDelete={remove}
                        onEdit={openEditModal}
                        onPreview={(document) => setPreview({ open: true, document })}
                        row={row}
                        rowNumber={rowStart + index}
                    />
                )} notFoundMessage="No documents found." />
                <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={changePerPage} className="-mt-4 rounded-b border border-t-0 bg-white" />
            </div>
            <DocumentModal
                document={modal.row}
                open={modal.open}
                options={options}
                progress={modal.progress}
                saving={modal.saving}
                onClose={closeModal}
                onSubmit={saveDocument}
            />
            <FileViewerModal
                files={rows.map(normalizeCrmDocumentPreview)}
                initialIndex={documentPreviewIndex(rows, preview.document)}
                open={preview.open}
                onClose={() => setPreview({ open: false, document: null })}
            />
            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
        </>
    );
}

function buildFilterFields(options, relatedEntity) {
    return [
        { name: "search", type: "text", placeholder: "Search documents...", showInToolbar: true },
        { name: "document_type", type: "select", placeholder: "All Document Types", options: toOptions(options.document_type || []) },
        ...crmActivityFilterFields({ staffOptions: options.assigned_to, authorField: "uploaded_by", authorLabel: "Uploaded By", dateLabel: "Upload Date", relatedEntity }),
    ];
}

function DocumentRow({ row, rowNumber, lookupMeta, onPreview, onEdit, onDelete, canEdit, canDelete }) {
    const related = relatedLabel(row);

    return (
        <DataTableRow>
            <DataTableCell className="text-slate-400">{rowNumber}</DataTableCell>
            <DataTableCell truncate title={display(row.original_name)}>{display(row.original_name)}</DataTableCell>
            <DataTableCell truncate title={related}>{related}</DataTableCell>
            <DataTableCell truncate title={display(row.document_type)}>
                <CrmOptionBadge value={row.document_type} group="document_types" meta={lookupMeta} />
            </DataTableCell>
            <DataTableCell truncate title={display(row.mime_type)}>{display(row.mime_type)}</DataTableCell>
            <DataTableCell truncate title={formatSize(row.size)}>{formatSize(row.size)}</DataTableCell>
            <DataTableCell truncate title={display(row.uploader?.name)}>{display(row.uploader?.name)}</DataTableCell>
            <DataTableCell truncate title={formatDateTime(row.created_at)}>{formatDateTime(row.created_at)}</DataTableCell>
            <DataTableCell>
                <div className="flex justify-end gap-1">
                    <Button type="button" size="sm" variant="outline" title="Preview document" onClick={() => onPreview(row)}>
                        <FileText className="size-4" />
                        Preview
                    </Button>
                    <DocumentActionDropdown
                        canDelete={canDelete}
                        canEdit={canEdit}
                        onDelete={onDelete}
                        onEdit={onEdit}
                        row={row}
                    />
                </div>
            </DataTableCell>
        </DataTableRow>
    );
}

function DocumentActionDropdown({ row, onEdit, onDelete, canEdit, canDelete }) {
    const items = [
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
            button={<TableMoreButton title="More document actions" />}
            position="bottom"
            width="w-[170px]"
            items={items}
        />
    );
}

function columns() {
    return [
        { label: "#", width: "60px" },
        { label: "Document", minWidth: "150px" },
        { label: "Related Record", minWidth: "250px" },
        { label: "Type", minWidth: "140px" },
        { label: "Mime Type", minWidth: "160px" },
        { label: "Size", minWidth: "100px" },
        { label: "Uploaded By", minWidth: "160px" },
        { label: "Uploaded At", minWidth: "180px" },
        { label: "Actions", className: "text-right" },
    ];
}

function PageHeader({ canCreate, onCreate }) {
    return (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
                <h1 className="text-2xl font-semibold text-foreground">Documents</h1>
                <p className="mt-1 text-sm text-muted-foreground">Upload and manage CRM documents against leads and customers.</p>
            </div>
            <div className="flex flex-wrap gap-2">
                {canCreate ? <Button type="button" title="Add Document" onClick={onCreate}><Plus />Add Document</Button> : null}
            </div>
        </div>
    );
}

function DocumentModal({ open, document = null, options = {}, progress = null, saving = false, onClose, onSubmit }) {
    const editing = Boolean(document?.id);
    const [relatedEntity, setRelatedEntity] = useState("lead");
    const [relatedId, setRelatedId] = useState("");
    const [documentType, setDocumentType] = useState("");
    const [originalName, setOriginalName] = useState("");
    const [files, setFiles] = useState([]);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!open) {
            return;
        }

        const entity = inferRelatedEntity(document || {}) || "lead";
        setRelatedEntity(entity);
        setRelatedId(idValue(document?.related_id));
        setDocumentType(document?.document_type || "");
        setOriginalName(document?.original_name || "");
        setFiles((current) => {
            current.forEach((item) => revokePreviewUrl(item.preview_url));
            return [];
        });
        setError("");
    }, [document, open]);

    useEffect(() => {
        if (open) {
            return;
        }

        setFiles((current) => {
            current.forEach((item) => revokePreviewUrl(item.preview_url));
            return [];
        });
    }, [open]);

    const addFiles = (selectedFiles = []) => {
        if (selectedFiles.length === 0) {
            return;
        }

        setError("");
        setFiles((current) => {
            if (editing) {
                current.forEach((item) => revokePreviewUrl(item.preview_url));
            }

            return editing ? selectedFiles : [...current, ...selectedFiles];
        });
    };

    const removeFile = (fileId) => {
        setFiles((current) => current.filter((item) => {
            if (item.id === fileId) {
                revokePreviewUrl(item.preview_url);
                return false;
            }

            return true;
        }));
    };

    const updateRelatedEntity = (value) => {
        setRelatedEntity(value);
        setRelatedId("");
    };

    const submit = (event) => {
        event.preventDefault();

        if (!relatedEntity || !relatedId) {
            setError("Related lead or customer is required.");
            return;
        }

        if (!documentType) {
            setError("Document type is required.");
            return;
        }

        if (!editing && files.length === 0) {
            setError("Please select at least one document file.");
            return;
        }

        setError("");
        onSubmit?.({
            document_type: documentType,
            files,
            original_name: originalName,
            related_entity: relatedEntity,
            related_id: relatedId,
        });
    };

    const progressTotal = Number(progress?.total || 0);
    const progressCompleted = Math.min(Number(progress?.completed || 0), progressTotal);
    const progressPercent = progressTotal > 0 ? Math.round((progressCompleted / progressTotal) * 100) : 0;
    const submitLabel = saving
        ? progress?.label || (editing ? "Saving..." : "Uploading Documents...")
        : editing ? "Save Changes" : "Upload Documents";

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && !saving ? onClose?.() : null}>
            <DialogContent className="flex max-h-[90vh] w-[min(720px,calc(100vw-2rem))] flex-col overflow-hidden">
                <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
                    <DialogHeader className="mb-4 shrink-0">
                        <DialogTitle>{editing ? "Edit Document" : "Add Documents"}</DialogTitle>
                    </DialogHeader>

                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-1">
                        <div className="grid gap-4 md:grid-cols-2">
                             <label className="space-y-2 text-sm ">
                                <span>
                                    Document Type
                                    <span className="text-red-500">*</span>
                                </span>
                                <select
                                    className="common-input-text w-full rounded-md border border-gray-200 p-2 text-sm"
                                    required
                                    value={documentType}
                                    onChange={(event) => setDocumentType(event.target.value)}
                                >
                                    {selectOptions(options.document_type).map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="space-y-2 text-sm">
                                <span>
                                    Related To Type
                                    <span className="text-red-500">*</span>
                                </span>
                                <select
                                    className="common-input-text w-full rounded-md border border-gray-200 p-2 text-sm"
                                    required
                                    value={relatedEntity}
                                    onChange={(event) => updateRelatedEntity(event.target.value)}
                                >
                                    {relatedEntityOptions().map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="space-y-2 text-sm col-span-full">
                                <span>
                                    Related Record
                                    <span className="text-red-500">*</span>
                                </span>
                                <AsyncSearchableSelect
                                    key={relatedEntity}
                                    endpoint={`/crm/related-records/${relatedEntity}`}
                                    value={relatedId}
                                    initialOptions={relatedRecordInitialOptions(document, relatedEntity)}
                                    valueKey="value"
                                    labelKey="label"
                                    descriptionKey="description"
                                    selectedParam="selected_id"
                                    remoteSearch
                                    placeholder={relatedEntity === "customer" ? "Select Customer" : "Select Lead"}
                                    searchPlaceholder={`Search ${relatedEntity === "customer" ? "customer" : "lead"}...`}
                                    emptyText={`No ${relatedEntity === "customer" ? "customers" : "leads"} found.`}
                                    disabled={saving}
                                    onChange={setRelatedId}
                                />
                            </label>

                        </div>

                        <div className="space-y-3">
                            <MediaFileUploader
                                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                buttonText={files.length > 0 ? "Add more documents" : "Choose document files"}
                                disabled={saving}
                                fileType="all"
                                hideQueue
                                multiple={!editing}
                                onUploaded={addFiles}
                                triggerHelpText="PDF, JPG, PNG, WEBP, DOC, and DOCX files."
                                triggerTitle={editing ? "Drag & drop or click to replace file" : "Drag & drop or click to upload"}
                                triggerVariant="dropzone"
                                uploadMode="direct"
                                validateFile={validateCrmDocumentFile}
                            />
                            {editing || files.length === 1 ? (
                                <label className="block space-y-1 text-sm">
                                    <span>Document Name</span>
                                    <input
                                        type="text"
                                        className="common-input-text w-full rounded-md border border-gray-200 p-2 text-sm"
                                        value={originalName}
                                        placeholder="Leave blank to use file name"
                                        onChange={(event) => setOriginalName(event.target.value)}
                                    />
                                </label>
                            ) : null}
                            {files.length > 0 ? (
                                <AttachmentComposer
                                    attachments={files}
                                    onRemove={(item) => removeFile(item.id)}
                                    variant="tiles"
                                />
                            ) : null}
                        </div>

                        {error ? (
                            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
                        ) : null}

                        {saving && progress ? (
                            <UploadProgress progress={progress} progressCompleted={progressCompleted} progressPercent={progressPercent} progressTotal={progressTotal} />
                        ) : null}
                    </div>

                    <DialogFooter className="shrink-0 border-t pt-3">
                        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={saving}>
                            {submitLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function UploadProgress({ progress, progressCompleted, progressPercent, progressTotal }) {
    return (
        <div className="rounded-md border border-sky-100 bg-sky-50 p-3">
            <div className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium text-sky-800">
                    {progress.label || "Uploading documents..."}
                </span>
                <span className="shrink-0 text-xs font-semibold text-sky-700">
                    {progressCompleted}/{progressTotal}
                </span>
            </div>
            {progress.fileName ? (
                <p className="mt-1 truncate text-xs text-sky-700">{progress.fileName}</p>
            ) : null}
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                <div
                    className="h-full rounded-full bg-sky-600 transition-all duration-300"
                    style={{ width: `${Math.max(progressPercent, progressTotal ? 8 : 0)}%` }}
                />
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
    return { search: "", document_type: "", uploaded_by: "", date_from: "", date_to: "", related_entity: "", related_id: "", per_page: 15 };
}

function relatedEntityOptions() {
    return [
        { value: "lead", label: "Lead" },
        { value: "customer", label: "Customer" },
    ];
}

function documentPayload(values) {
    return normalizePayload(ENTITY, values);
}

function relatedLabel(row) {
    const entity = inferRelatedEntity(row);
    const related = row.related || {};
    const code = entity === "customer" ? related.customer_code : related.lead_code;
    const name = related.name || related.company_name || related.subject;

    return [code, name].filter(Boolean).join(" - ")
        || [display(entity || row.related_type), row.related_id ? `#${row.related_id}` : ""].filter(Boolean).join(" ");
}

function relatedRecordInitialOptions(document = {}, relatedEntity = "") {
    if (!document?.related_id || inferRelatedEntity(document) !== relatedEntity) {
        return [];
    }

    const label = relatedLabel(document);

    return label ? [{
        value: idValue(document.related_id),
        label,
        description: relatedEntity === "customer" ? "Customer" : "Lead",
    }] : [];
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

function selectOptions(values = []) {
    return [{ value: "", label: "Select" }, ...toOptions(values)];
}

function validateCrmDocumentFile(file) {
    const extension = String(file?.name || "").split(".").pop().toLowerCase();
    const allowedExtensions = ["pdf", "jpg", "jpeg", "png", "webp", "doc", "docx"];
    const maxSizeBytes = 10 * 1024 * 1024;

    if (!allowedExtensions.includes(extension)) {
        return `${file.name}: Unsupported CRM document type. Allowed: ${allowedExtensions.join(", ")}`;
    }

    if (file.size > maxSizeBytes) {
        return `${file.name}: File exceeds max size of 10 MB`;
    }

    return null;
}

function normalizeCrmDocumentPreview(document = {}) {
    return {
        ...document,
        name: document.original_name || document.name || "CRM Document",
        size: document.size ? formatBytes(document.size) : "",
        type: document.mime_type || document.type || "",
        url: document.url || document.path || "",
    };
}

function documentPreviewIndex(documents = [], activeDocument = null) {
    if (!activeDocument?.id) {
        return 0;
    }

    const index = documents.findIndex((document) => String(document.id) === String(activeDocument.id));

    return index >= 0 ? index : 0;
}

function revokePreviewUrl(url) {
    if (url) {
        URL.revokeObjectURL(url);
    }
}

function formatBytes(bytes) {
    const value = Number(bytes || 0);

    if (!value) {
        return "";
    }

    const units = ["B", "KB", "MB", "GB"];
    const unitIndex = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
    const size = value / 1024 ** unitIndex;

    return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}
