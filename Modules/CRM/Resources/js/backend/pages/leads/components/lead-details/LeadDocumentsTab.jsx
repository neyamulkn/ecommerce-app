import { useEffect, useState } from "react";

import AttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import FileViewerModal from "@backend/components/media/file/FileViewerModal";
import MediaFileUploader from "@backend/components/media/file/MediaFileUploader";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";
import { crmService } from "../../../../services/crmService";
import { normalizePayload } from "../../../../utils/crmFormHelpers";
import LeadManageTab from "./LeadManageTab";
import { permissionsFor, selectOptions } from "./leadDetailHelpers.jsx";

const config = {
    title: "Document",
    entity: "documents",
    columns: ["original_name", "document_type", "mime_type", "size", "created_at"],
    optionGroups: { document_type: "document_types" },
};

export default function LeadDocumentsTab({ lead, rows = [], options = {}, onChanged, autoOpenCreate }) {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const permissions = permissionsFor(can, "documents");
    const [modal, setModal] = useState({ open: false, row: null, saving: false, progress: null });
    const [preview, setPreview] = useState({ open: false, document: null });
    const [downloading, setDownloading] = useState(false);

    useEffect(() => {
        if (autoOpenCreate) {
            setModal({ open: true, row: null, saving: false, progress: null });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoOpenCreate]);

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
                    ...(files[0] ? { file: files[0].file } : {}),
                }, lead, modal.row);

                await crmService.update("documents", modal.row.id, payload);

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

                    const payload = documentPayload({
                        document_type: values.document_type,
                        original_name: files.length === 1 ? values.original_name : "",
                        file: item.file,
                    }, lead);

                    await crmService.create("documents", payload);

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
            }

            toastNotify.success(editing ? "Document updated." : `${files.length} document${files.length === 1 ? "" : "s"} uploaded.`);
            closeModal();
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save document.");
        } finally {
            setModal((current) => ({ ...current, saving: false, progress: null }));
        }
    };

    const removeDocument = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Document",
            message: "This record will be deleted from the lead workspace.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await crmService.remove("documents", row.id);
            toastNotify.success("Document deleted.");
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete document");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const downloadAllDocuments = async () => {
        setDownloading(true);

        try {
            const response = await crmService.downloadLeadDocuments(lead.id);
            downloadBlob(response.data, leadDocumentsZipName(lead), response.headers?.["content-disposition"]);
            toastNotify.success("Document ZIP download started.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to download documents.");
        } finally {
            setDownloading(false);
        }
    };

    return (
        <>
            <LeadManageTab
                config={{ ...config, permissions }}
                downloading={downloading}
                rows={rows}
                onAdd={() => setModal({ open: true, row: null, saving: false, progress: null })}
                onDownloadAll={downloadAllDocuments}
                onEdit={(row) => setModal({ open: true, row, saving: false, progress: null })}
                onDelete={removeDocument}
                onPreview={(document) => setPreview({ open: true, document })}
            />
            <LeadDocumentModal
                open={modal.open}
                document={modal.row}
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
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}

function LeadDocumentModal({ open, document = null, options = {}, progress = null, saving = false, onClose, onSubmit }) {
    const editing = Boolean(document?.id);
    const [documentType, setDocumentType] = useState("");
    const [originalName, setOriginalName] = useState("");
    const [files, setFiles] = useState([]);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!open) {
            return;
        }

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

    const submit = (event) => {
        event.preventDefault();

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
            <DialogContent className="flex max-h-[90vh] w-[min(680px,calc(100vw-2rem))] flex-col overflow-hidden">
                <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
                    <DialogHeader className="shrink-0 mb-4">
                        <DialogTitle>{editing ? "Edit Document" : "Add Documents"}</DialogTitle>
                    </DialogHeader>

                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-1">
                        <div className="grid gap-4 md:grid-cols-2">
                            <label className="space-y-2 text-sm">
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
                            {files.length > 0 && (
                                <AttachmentComposer
                                    attachments={files}
                                    onRemove={(item) => removeFile(item.id)}
                                    variant="tiles"
                                />
                            )
                            }
                        </div>

                        {error ? (
                            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
                        ) : null}

                        {saving && progress ? (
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

function documentPayload(values, lead) {
    return normalizePayload("documents", {
        ...values,
        related_entity: "lead",
        related_id: lead.id,
    });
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

function downloadBlob(blob, fallbackName, contentDisposition = "") {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filenameFromDisposition(contentDisposition) || fallbackName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function filenameFromDisposition(contentDisposition = "") {
    const utfMatch = String(contentDisposition).match(/filename\*=UTF-8''([^;]+)/i);

    if (utfMatch?.[1]) {
        try {
            return decodeURIComponent(utfMatch[1]);
        } catch {
            return utfMatch[1];
        }
    }

    const match = String(contentDisposition).match(/filename="?([^";]+)"?/i);

    return match?.[1] || "";
}

function leadDocumentsZipName(lead = {}) {
    const code = String(lead.lead_code || `lead-${lead.id || "documents"}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    return `${code || "lead"}-documents.zip`;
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
