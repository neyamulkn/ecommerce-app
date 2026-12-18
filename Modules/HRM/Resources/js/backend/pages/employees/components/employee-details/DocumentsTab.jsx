import { FileText, Plus, Trash2 } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../../../services/hrmService";

const DEFAULT_DOCUMENT_TYPES = [
    { value: "nid", label: "NID" },
    { value: "passport", label: "Passport" },
    { value: "cv", label: "CV" },
    { value: "appointment_letter", label: "Appointment Letter" },
    { value: "contract", label: "Contract" },
    { value: "certificate", label: "Certificate" },
    { value: "experience_letter", label: "Experience Letter" },
    { value: "other", label: "Other" },
];

export default function DocumentsTab({ employee, onChanged }) {
    const can = useCan();
    const canEdit = can("hrm-employees-edit");
    const confirmModal = useConfirmAlertModalHook();

    const openUploadModal = () => {
        openFormModal({
            mode: "create",
            title: "Upload Document",
            buttonName: "Upload",
            maxWidth: "sm:max-w-lg",
            initialData: { type: DEFAULT_DOCUMENT_TYPES[0].value, title: "", expiry_date: "" },
            fields: [
                { name: "type", label: "Document Type", type: "select", required: true, options: DEFAULT_DOCUMENT_TYPES },
                { name: "title", label: "Title", type: "text", required: true, placeholder: "e.g. National ID Card" },
                { name: "file", label: "File", type: "file", required: true, accept: ".pdf,.jpg,.jpeg,.png,.doc,.docx", maxSize: "10MB" },
                { name: "expiry_date", label: "Expiry Date", type: "date" },
            ],
            onSubmit: async ({ inputValues }) => {
                const formData = new FormData();
                formData.append("type", inputValues.type);
                formData.append("title", inputValues.title);
                if (inputValues.expiry_date) formData.append("expiry_date", inputValues.expiry_date);
                if (inputValues.file instanceof File) formData.append("file", inputValues.file);

                try {
                    const response = await hrmService.employees.documents.create(employee.id, formData);
                    toastNotify.success(response.data?.message || "Document uploaded.");
                    onChanged?.();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Upload failed");
                    throw error;
                }
            },
        });
    };

    const removeDocument = async (document) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Remove Document",
            message: `Remove "${document.title}"?`,
            type: "danger",
            confirmText: "Yes, Remove",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await hrmService.employees.documents.destroy(employee.id, document.id);
            toastNotify.success("Document removed.");
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to remove");
        }
        confirmModal.handleAlertClose();
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Documents</h3>
                {canEdit && <Button type="button" size="sm" className="gap-1" title="Upload employee document" onClick={openUploadModal}><Plus size={14} /> Upload Document</Button>}
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
                {employee.documents?.length ? employee.documents.map((document) => (
                    <div key={document.id} className="flex items-center gap-3 p-3 text-sm">
                        <FileText size={16} className="text-slate-400" />
                        <div className="min-w-0 flex-1">
                            <a href={document.file_url} target="_blank" rel="noreferrer" className="font-medium text-slate-800 hover:underline">{document.title}</a>
                            <div className="text-xs text-slate-400">
                                {documentTypeLabel(document.type)}
                                {document.expiry_date && ` · Expires ${formatDate(document.expiry_date)}`}
                            </div>
                        </div>
                        {canEdit && <Button type="button" variant="ghost" size="icon" title={`Remove ${document.title}`} onClick={() => removeDocument(document)}>
                            <Trash2 size={14} className="text-red-500" />
                        </Button>}
                    </div>
                )) : <p className="p-4 text-sm text-slate-400">No documents uploaded.</p>}
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function documentTypeLabel(value) {
    return DEFAULT_DOCUMENT_TYPES.find((type) => type.value === value)?.label || titleCase(value);
}

function titleCase(value) {
    return String(value || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
